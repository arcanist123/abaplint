import {ver, seq, optPrio, altPrio, Expression, plusPrio, tok, AlsoIn} from "../combi";
import {SQLSource, SQLFieldName, SQLAliasField, Dynamic, SQLIn, SQLCompareOperator, SQLFunction, SQLAggregation, SQLCase, Source, SimpleSource3, SQLPathForColumn, ConstantString, Integer} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {SQLSetOpGroup} from "./sql_set_op_group";
import {buildSelectCore} from "./_select_core";
import {SQLLikeRegexpr} from "./sql_like_regexpr";
import {SQLTypedLiteral} from "./sql_typed_literal";

export class SQLCompare extends Expression {
  public getRunnable(): IStatementRunnable {
    const subSelect = ver(Release.v750, SQLSetOpGroup, {also: AlsoIn.OpenABAP});
    const simpleSubSelect = seq("(", "SELECT", buildSelectCore(undefined, false), ")");
    const simpleScalarSubSelect = ver(Release.v740sp08, simpleSubSelect, {also: AlsoIn.OpenABAP});

    const between = seq("BETWEEN", SQLSource, "AND", SQLSource);

    const like = seq("LIKE", SQLSource, optPrio(seq("ESCAPE", SQLSource)));

    const nul = seq("IS", optPrio("NOT"), altPrio("NULL", ver(Release.v753, "INITIAL", {also: AlsoIn.OpenABAP})));

    const sub = seq(optPrio(altPrio("ALL", "ANY", "SOME")), altPrio(subSelect, simpleScalarSubSelect));

    const source = new SQLSource();

    const paren = seq(tok(ParenLeftW), Source, tok(WParenRightW));
    const at = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleSource3, paren)), {also: AlsoIn.OpenABAP});

    // a dash without whitespace on either side is a component selector, eg. "host-comp"
    const minus = altPrio(tok(WDashW), tok(WDash), tok(DashW));
    const operator = altPrio("+", minus, "*", "/");
    const arith = ver(Release.v750, plusPrio(seq(operator, altPrio(SQLFieldName, Integer))), {also: AlsoIn.OpenABAP});
    // the left hand side can also concatenate with &&, the right hand side can not
    const arithmetic = seq(operator, altPrio(SQLTypedLiteral, SQLFieldName, Integer));
    const concat = seq("&&", altPrio(SQLTypedLiteral, SQLFieldName, Integer, ConstantString, at));
    const arithLeft = ver(Release.v750, plusPrio(altPrio(arithmetic, concat)), {also: AlsoIn.OpenABAP});

    const lhs = altPrio(SQLCase, SQLAggregation, SQLFunction, seq(ConstantString, optPrio(arithLeft)),
                        seq(altPrio(SQLTypedLiteral, SQLPathForColumn, SQLAliasField, SQLFieldName, Integer), optPrio(arithLeft)),
                        seq(at, optPrio(arithLeft)));
    // SQL expressions on the right side of a WHERE comparison, from 7.55, "param EQ ( CASE ... END )"
    const parenCase = ver(Release.v755, seq(tok(WParenLeftW), SQLCase, tok(WParenRightW)), {also: AlsoIn.OpenABAP});
    const rhs = altPrio(seq(SQLCompareOperator, altPrio(sub, SQLCase, parenCase, SQLAggregation, SQLFunction, seq(source, optPrio(arith)))),
                        seq(optPrio("NOT"), altPrio(SQLIn, like, between)),
                        SQLLikeRegexpr,
                        nul);
    const rett = seq(lhs, rhs);

    const exists = seq("EXISTS", altPrio(subSelect, simpleSubSelect));

    return altPrio(exists, Dynamic, rett);
  }
}
