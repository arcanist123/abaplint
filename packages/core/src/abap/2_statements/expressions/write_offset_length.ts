import {regex as reg, Expression, opt, tok, alt, seq} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {ParenLeft, ParenRightW, WParenLeft, ParenRight} from "../../1_lexer/tokens";
import {SimpleFieldChain2} from "./simple_field_chain2";
import {WriteNewLinePosition} from "./write_new_line_position";

export class WriteOffsetLength extends Expression {
  public getRunnable(): IStatementRunnable {

    const simple = new SimpleFieldChain2();
    const dereference = new SimpleFieldChain2({dereference: true});
    const number = reg(/^\d+$/);

    // "*" is the minimum length, "**" the maximum length
    const star = reg(/^\*$/);
    const stars = reg(/^\*\*?$/);

    const post = (chain: SimpleFieldChain2, special = stars) => seq(alt(chain, number, special), alt(tok(ParenRightW), tok(ParenRight)));
    const length = seq(tok(ParenLeft), post(dereference));
    const lengthOnly = seq(tok(WParenLeft), post(simple));
    // a blank between the position and the length is not expected, so "**" is not taken here
    const lengthAfterBlank = seq(tok(WParenLeft), post(simple, star));

    const newLine = alt(seq(alt(WriteNewLinePosition, reg(/^\/\d+$/)), opt(length)),
                        seq(reg(/^\/\w+$/), lengthAfterBlank),
                        seq("/", opt(alt(length, lengthAfterBlank))));

    const at = seq("AT", alt(newLine,
                             seq(tok(WParenLeft), post(dereference)),
                             seq(alt(dereference, number), opt(length)),
                             seq(alt(simple, number), lengthAfterBlank)));

    // without "AT" a dereferenced data reference is only expected together with the slash
    const withoutAt = alt(newLine,
                          lengthOnly,
                          seq(number, opt(alt(seq(tok(ParenLeft), post(simple)), lengthAfterBlank))),
                          // a variable as the position is only expected behind "AT", so "**" is not taken here
                          seq(simple, opt(alt(seq(tok(ParenLeft), post(simple, star)), lengthAfterBlank))));

    return alt(at, withoutAt);
  }
}
