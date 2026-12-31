import {ver, seq, optPrio, altPrio, Expression, plusPrio, tok, AlsoIn} from "../combi";
import {SQLSource, SQLFieldName, SQLAliasField, Dynamic, SQLIn, SQLCompareOperator, SQLFunction, SQLAggregation, SQLCase, Source, SimpleSource3, SQLPathForColumn, ConstantString, Integer, SQLField} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {SQLSetOpGroup} from "./sql_set_op_group";
import {buildSelectCore} from "./_select_core";
import {SQLLikeRegexpr} from "./sql_like_regexpr";

export class SQLCompare extends Expression {
  private readonly inCase: boolean;

  /** inCase: a comparison in the condition of CASE */
  public constructor(inCase: boolean = false) {
    super();
    this.inCase = inCase;
  }

  public getRunnable(): IStatementRunnable {
    const subSelect = ver(Release.v750, SQLSetOpGroup, {also: AlsoIn.OpenABAP});
    const simpleSubSelect = seq("(", "SELECT", buildSelectCore(undefined, false), ")");
    const simpleScalarSubSelect = ver(Release.v740sp08, simpleSubSelect, {also: AlsoIn.OpenABAP});

    const like = seq("LIKE", SQLSource, optPrio(seq("ESCAPE", SQLSource)));

    const nul = seq("IS", optPrio("NOT"), altPrio("NULL", ver(Release.v753, "INITIAL", {also: AlsoIn.OpenABAP})));

    const sub = seq(optPrio(altPrio("ALL", "ANY", "SOME")), altPrio(subSelect, simpleScalarSubSelect));

    const source = new SQLSource();

    const paren = seq(tok(ParenLeftW), Source, tok(WParenRightW));
    const at = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleSource3, paren)), {also: AlsoIn.OpenABAP});

    // a dash without whitespace on either side is a component selector, eg. "host-comp"
    const minus = altPrio(tok(WDashW), tok(WDash), tok(DashW));
    const arithmetic = seq(altPrio("+", minus, "*", "/"), altPrio(SQLFieldName, Integer));
    const arith = ver(Release.v750, plusPrio(arithmetic), {also: AlsoIn.OpenABAP});

    // "n > - m", "n > ( m + 1 )" and "n > - @( i + 1 )", in CASE only
    const calculation = altPrio(SQLField.buildCalculation().minusOrParen, seq(tok(WDashW), at, optPrio(arith)));
    const limit = this.inCase ? altPrio(SQLSource, calculation) : new SQLSource();
    const between = seq("BETWEEN", limit, "AND", limit);

    // the left hand side can also concatenate with &&, the right hand side can not
    const concat = seq("&&", altPrio(SQLFieldName, Integer, ConstantString, at));
    const arithLeft = ver(Release.v750, plusPrio(altPrio(arithmetic, concat)), {also: AlsoIn.OpenABAP});

    const lhs = altPrio(SQLCase, SQLAggregation, SQLFunction, seq(ConstantString, optPrio(arithLeft)),
                        seq(altPrio(SQLPathForColumn, SQLAliasField, SQLFieldName, Integer), optPrio(arithLeft)),
                        seq(at, optPrio(arithLeft)));
    // SQL expressions on the right side of a WHERE comparison, from 7.55, "param EQ ( CASE ... END )"
    const parenCase = ver(Release.v755, seq(tok(WParenLeftW), SQLCase, tok(WParenRightW)), {also: AlsoIn.OpenABAP});
    const value = altPrio(SQLAggregation, SQLFunction, seq(source, optPrio(arith)));
    // "-5" is a literal, so the calculation is the last one
    const right = this.inCase ? altPrio(value, calculation) : altPrio(parenCase, value);
    const rhs = altPrio(seq(SQLCompareOperator, altPrio(sub, SQLCase, right)),
                        seq(optPrio("NOT"), altPrio(SQLIn, like, between)),
                        SQLLikeRegexpr,
                        nul);
    const rett = seq(lhs, rhs);

    const exists = seq("EXISTS", altPrio(subSelect, simpleSubSelect));

    return altPrio(exists, Dynamic, rett);
  }
}
