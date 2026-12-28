import {seq, tok, regex, ver, Expression} from "../combi";
import {ParenLeftW} from "../../1_lexer/tokens";
import {Cond} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

/** "boolc( a = b )" alone, for functional operand positions in versions where Source is not possible, the children are
 * the same as in Source */
export class BoolcSource extends Expression {
  public getRunnable(): IStatementRunnable {
    return ver(Release.v702, seq(regex(/^BOOLC$/i), tok(ParenLeftW), Cond, ")"));
  }
}
