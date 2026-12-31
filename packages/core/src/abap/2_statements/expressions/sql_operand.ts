import {Expression, ver, seq, tok, altPrio, optPrio, starPrio, stopBefore1, AlsoIn} from "../combi";
import {Constant, SQLAggregation, SQLCase, SQLFieldName, SQLFunction, SQLPathForColumn, SQLTypedLiteral, SimpleSource3, Source} from ".";
import {Release} from "../../../version";
import {At, DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** one operand of a list of operands, a SQL expression without an alias name */
export class SQLOperand extends Expression {
  public getRunnable(): IStatementRunnable {
    const right = altPrio(tok(WParenRightW), tok(WParenRight));

    const hostParen = seq(tok(ParenLeftW), Source, right);
    const host = ver(Release.v740sp05, seq(altPrio(tok(WAt), tok(At)), altPrio(SimpleSource3, hostParen)), {also: AlsoIn.OpenABAP});

    // parentheses are only tried at one place per level, else deep nesting gets exponential
    const paren = seq(altPrio(tok(WParenLeftW), tok(ParenLeftW)), SQLOperand, right);
    const value = altPrio(paren, SQLCase, SQLAggregation, SQLFunction, SQLPathForColumn, SQLTypedLiteral, SQLFieldName, host, Constant);

    // a "-" without blanks is part of a name, "@sy-uname", and not a subtraction
    const operator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");
    // one minus is possible in front of the first value, "-(" needs a blank
    const minus = altPrio(tok(WDashW), seq(tok(WDash), stopBefore1("(")));

    return seq(optPrio(minus), value, starPrio(seq(operator, value)));
  }
}
