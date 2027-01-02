import {seq, tok, regex as reg, Expression} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** a component of a substructure in the key of CREATE DATA, "struc-comp". Only one dash is expected to be possible, unlike in TYPES */
export class SubstructureComponent extends Expression {
  public getRunnable(): IStatementRunnable {
    const structure = reg(/^!?(?!\d)(\/\w+\/)?[\w%$\?#\*]+$/);
    const component = reg(/^(\/\w+\/)?[\w%$\?#\*]+$/);

    return seq(structure, tok(Dash), component);
  }
}
