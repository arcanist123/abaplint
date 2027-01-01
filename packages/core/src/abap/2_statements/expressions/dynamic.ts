import {seq, altPrio, tok, Expression} from "../combi";
import {WParenLeft, ParenLeft, ParenRightW, ParenRight, Dash, Plus} from "../../1_lexer/tokens";
import {FieldChain, Constant, Integer} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** negative: see FieldOffset, for the offset and length of the name in parentheses */
export class Dynamic extends Expression {
  private readonly options: {negative?: boolean};

  public constructor(options: {negative?: boolean} = {}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    // a number with a sign directly after the parenthesis, "(-1)"
    const signed = seq(altPrio(tok(Dash), tok(Plus)), Integer);

    const ret = seq(altPrio(tok(WParenLeft), tok(ParenLeft)),
                    altPrio(new FieldChain(this.options), Constant, signed),
                    altPrio(tok(ParenRightW), tok(ParenRight)));

    return ret;
  }
}