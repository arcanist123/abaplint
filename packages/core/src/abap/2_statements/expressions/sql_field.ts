import {plusPrio, seq, ver, tok, Expression, optPrio, altPrio, AlsoIn} from "../combi";
import {Constant, SQLFieldName, SQLAggregation, SQLCase, SQLAsName, SimpleFieldChain2, Source, SQLTypedLiteral} from ".";
import {Release} from "../../../version";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {SQLFunction} from "./sql_function";
import {SQLPathForColumn} from "./sql_path_for_column";
import {SQLParenCalculation} from "./sql_paren_calculation";


export class SQLField extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(SQLField.buildCalculation().calculation, optPrio(seq("AS", SQLAsName)));
  }

  /** paren: a calculation in parentheses, calculation: possibly without parentheses,
   *  minusOrParen: one that starts with a minus or a parenthesis */
  public static buildCalculation(): {paren: IStatementRunnable, calculation: IStatementRunnable, minusOrParen: IStatementRunnable} {

    // a variable is tried first, it has no "Source" in the tree
    const atParen = seq(tok(ParenLeftW), altPrio(seq(SimpleFieldChain2, tok(WParenRightW)), seq(Source, tok(WParenRightW))));
    const abap = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleFieldChain2, atParen)), {also: AlsoIn.OpenABAP});

    // a "-" without blanks is part of a name, "@sy-uname", and not a subtraction
    const operator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");

    const parenFieldName = seq(tok(WParenLeftW), altPrio(SQLFieldName, Constant), altPrio(tok(WParenRightW), tok(WParenRight)));

    const fieldNoAgg = altPrio(SQLCase,
                               SQLFunction,
                               SQLPathForColumn,
                               SQLTypedLiteral,
                               SQLFieldName,
                               abap,
                               Constant,
                               parenFieldName);

    const field = altPrio(SQLAggregation, fieldNoAgg);

    const parenField = seq(tok(WParenLeftW), field, tok(WParenRightW));
    const parenFieldNoAgg = seq(tok(WParenLeftW), fieldNoAgg, tok(WParenRightW));

    const buildArith = (withAgg: IStatementRunnable, noAgg: IStatementRunnable) => altPrio(
      ver(Release.v754, plusPrio(seq(operator, withAgg)), {also: AlsoIn.OpenABAP}),
      ver(Release.v740sp05, plusPrio(seq(operator, noAgg)), {also: AlsoIn.OpenABAP}));

    // parentheses inside of parentheses are only tried at one place per level, else deep nesting gets exponential
    const nested = ver(Release.v754, SQLParenCalculation, {also: AlsoIn.OpenABAP});
    const innerArith = buildArith(altPrio(parenField, field, nested), altPrio(parenFieldNoAgg, fieldNoAgg));
    // one minus is possible in front of the first operand, not directly behind an operator
    const paren = seq(tok(WParenLeftW), optPrio("-"), altPrio(field, nested), optPrio(innerArith), tok(WParenRightW));

    const arith = buildArith(altPrio(paren, parenField, field), altPrio(paren, parenFieldNoAgg, fieldNoAgg));
    const calculation = seq(optPrio("-"), altPrio(paren, field), optPrio(arith));
    // a blank is needed in front of the minus, "n >-m" is not possible
    const minusOrParen = seq(altPrio(seq(altPrio(tok(WDashW), tok(WDash)), altPrio(paren, field)), paren), optPrio(arith));

    return {paren, calculation, minusOrParen};
  }
}
