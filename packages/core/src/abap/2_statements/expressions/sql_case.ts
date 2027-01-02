import {SimpleFieldChain2, SimpleSource3, Source, SQLAggregation, SQLFunction, SQLPathForColumn, SQLTypedLiteral} from ".";
import {Release} from "../../../version";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRightW, WPlusW} from "../../1_lexer/tokens";
import {Expression, ver, seq, tok, optPrio, altPrio, starPrio, plusPrio, AlsoIn} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Constant} from "./constant";
import {SQLCond} from "./sql_cond";
import {SQLField} from "./sql_field";
import {SQLFieldName} from "./sql_field_name";
import {SQLSource} from "./sql_source";
export class SQLCase extends Expression {
  public getRunnable(): IStatementRunnable {
    const abap = seq(tok(WAt), SimpleFieldChain2);

    const hostParen = seq(tok(ParenLeftW), Source, tok(WParenRightW));
    const host = seq(tok(WAt), altPrio(SimpleSource3, hostParen));

    const field = altPrio(SQLAggregation,
                          SQLCase,
                          SQLFunction,
                          SQLPathForColumn,
                          SQLFieldName,
                          Constant);
    // a "-" without blanks is part of a name, "@sy-uname", and not a subtraction
    const operator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");
    const {paren, calculation, minusOrParen} = SQLField.buildCalculation();
    // a blank is needed in front of a host variable, "n -@i" is not possible
    const operatorW = altPrio(tok(WPlusW), tok(WDashW), "*", "/", "&&");
    const sub = altPrio(seq(operatorW, altPrio(host, SQLTypedLiteral)),
                        seq(operator, altPrio(paren, field)));

    const source = altPrio(SQLCase, SQLAggregation, SQLFunction, SQLPathForColumn, SQLFieldName, SQLSource, Constant);
    // everything else in parentheses is left to "paren", else a nested CASE with an error is tried twice per level
    const parenSource = seq(tok(WParenLeftW), altPrio(SQLFieldName, SQLSource), tok(WParenRightW));
    const val = altPrio(new SQLCond(true), SQLPathForColumn, Constant, abap, minusOrParen);
    const result = seq(altPrio(parenSource, seq(optPrio("-"), altPrio(source, paren))), starPrio(sub));
    const when = seq("WHEN", val, "THEN", result);
    // CASE with an operand, the calculation is tried first: it is what is expected here, and with the condition first a
    // nested CASE is parsed twice per level
    const whenValue = seq("WHEN", altPrio(seq(calculation, "THEN"), seq(new SQLCond(true), "THEN")), result);
    const else_ = seq("ELSE", result);
    const branches = altPrio(plusPrio(when), seq(calculation, plusPrio(whenValue)));

    return ver(Release.v740sp05, seq("CASE", branches, optPrio(else_), "END"), {also: AlsoIn.OpenABAP});
  }
}