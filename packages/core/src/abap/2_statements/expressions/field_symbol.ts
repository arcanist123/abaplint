import {regex as reg, Expression, altPrio, tok, seq, plusPrio, optPrio} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

export class FieldSymbol extends Expression {
  public getRunnable(): IStatementRunnable {
    const dashes = seq(reg(/^!?<[\w\/%$\*]+$/), plusPrio(seq(tok(Dash), optPrio(reg(/^[\w\/%$\*]+$/)))), reg(/^[\w\/%$\*]+>$/));

    return altPrio(reg(/^!?<[\w\/%$\*\?]+>$/), dashes);
  }
}