import {ver, seq, optPrio, altPrio, Expression, plusPrio, starPrio, tok, AlsoIn} from "../combi";
import {SQLSource, SQLFieldName, SQLAliasField, Dynamic, SQLIn, SQLCompareOperator, SQLFunction, SQLAggregation, SQLCase, Source, SimpleSource3, SQLPathForColumn, ConstantString, ConcatenatedConstant, Constant, Integer, SQLField, SQLTypedLiteral} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenRightW, WPlusW} from "../../1_lexer/tokens";
import {SQLSetOpGroup} from "./sql_set_op_group";
import {buildSelectCore} from "./_select_core";
import {SQLLikeRegexpr} from "./sql_like_regexpr";

export class SQLCompare extends Expression {
  public readonly inCase: boolean;
  private readonly inOn: boolean;

  /** inCase: a comparison in the condition of CASE, inOn: in the ON condition of a join or an association */
  public constructor(inCase: boolean = false, inOn: boolean = false) {
    super();
    this.inCase = inCase;
    this.inOn = inOn;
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
    const arithOperator = altPrio("+", minus, "*", "/");
    const arithmetic = seq(arithOperator, altPrio(SQLFieldName, Integer));
    const arith = ver(Release.v750, plusPrio(arithmetic), {also: AlsoIn.OpenABAP});

    // in CASE the right side can be any calculation, "n > abs( m ) + 1", "n > m + @i", "n > - m" and "n > ( m + 1 )"
    const {paren: parenCalculation, minusOrParen} = SQLField.buildCalculation();
    const named = altPrio(SQLTypedLiteral, SQLAggregation, SQLFunction, SQLFieldName);
    // a path is not possible in ON
    const number = this.inOn ? altPrio(parenCalculation, SQLCase, named, Integer, at)
      : altPrio(parenCalculation, SQLCase, SQLPathForColumn, named, Integer, at);
    // the operators need blanks, only the minus can be directly in front of a name, "m -n", but not "m -1"
    const buildNext = (operand: IStatementRunnable) => ver(Release.v750, altPrio(
      seq(altPrio(tok(WPlusW), tok(WDashW), "*", "/"), operand),
      seq(tok(WDash), named)), {also: AlsoIn.OpenABAP});
    const next = buildNext(altPrio(number, Constant));
    // functions, aggregates and CASE are not possible as operands of &&
    const character = altPrio(parenCalculation, SQLTypedLiteral, SQLPathForColumn, SQLFieldName, Constant, at);
    const chain = ver(Release.v750, plusPrio(seq("&&", character)), {also: AlsoIn.OpenABAP});
    // "-5" is a literal, so the minus is behind the source
    const calculation = altPrio(seq(altPrio(SQLCase, SQLAggregation, SQLFunction), starPrio(next)),
                                seq(altPrio(SQLPathForColumn, source, minusOrParen, seq(tok(WDashW), at)), altPrio(chain, starPrio(next))));
    // outside of CASE a path on the right side needs a prefix like a column, "n = tab~\_assoc-n"
    const operandRight = this.inOn ? source : altPrio(new SQLPathForColumn(true), source);
    const limit = this.inCase ? calculation : altPrio(SQLFunction, operandRight);
    const between = seq("BETWEEN", limit, "AND", limit);

    // the left hand side can also concatenate with &&, the right hand side can not
    const column = this.inOn ? new SQLFieldName() : altPrio(SQLPathForColumn, SQLFieldName);
    const literal = altPrio(ConcatenatedConstant, ConstantString);
    const concat = ver(Release.v750, seq("&&", altPrio(parenCalculation, SQLTypedLiteral, column, Integer, literal, at)),
                       {also: AlsoIn.OpenABAP});
    const nextLeft = buildNext(number);
    const arithLeft = altPrio(nextLeft, ver(Release.v750, seq(arithOperator, altPrio(column, Integer)), {also: AlsoIn.OpenABAP}), concat);
    const minusLeft = ver(Release.v750, altPrio(seq(tok(WDashW), number), seq(tok(WDash), named)), {also: AlsoIn.OpenABAP});

    const lhs = altPrio(seq(altPrio(SQLCase, SQLAggregation, SQLFunction), starPrio(nextLeft)),
                        seq(altPrio(literal, SQLPathForColumn, SQLAliasField, SQLFieldName, Integer, at), starPrio(arithLeft)),
                        seq(parenCalculation, altPrio(plusPrio(concat), starPrio(nextLeft))),
                        seq(minusLeft, starPrio(nextLeft)));
    // SQL expressions on the right side of a WHERE comparison, from 7.55, "n = ( m + 1 )". No operator can follow the
    // closing parenthesis, and BETWEEN, IN and LIKE do not take a parenthesis there
    const parenRight = ver(Release.v755, parenCalculation, {also: AlsoIn.OpenABAP});
    const calculated = seq(source, optPrio(arith));
    const value = altPrio(SQLAggregation, SQLFunction, this.inOn ? calculated : altPrio(new SQLPathForColumn(true), calculated));
    const right = this.inCase ? calculation : altPrio(SQLCase, parenRight, value);
    const rhs = altPrio(seq(SQLCompareOperator, altPrio(sub, right)),
                        seq(optPrio("NOT"), altPrio(SQLIn, like, between)),
                        SQLLikeRegexpr,
                        nul);
    const rett = seq(lhs, rhs);

    const exists = seq("EXISTS", altPrio(subSelect, simpleSubSelect));

    return altPrio(exists, Dynamic, rett);
  }
}
