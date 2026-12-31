import {regex as reg, Expression, tok, altPrio, seq, starPrio} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Dash, InstanceArrow, StaticArrow} from "../../1_lexer/tokens";
import {AttributeName} from "./attribute_name";
import {ComponentName} from "./component_name";
import {Dereference} from "./dereference";

/** a variable as the position in a new line, "/pos" or "/struc-pos", the slash and the first name are a single token */
export class WriteNewLinePosition extends Expression {
  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);
    const chain = starPrio(altPrio(Dereference, attr, comp));

    const name = reg(/^\/\w*[a-zA-Z_%$][\w*%$?#]*(~\w+)?$/);
    // like FieldSymbol, the name can contain a dash
    const fieldSymbol = altPrio(reg(/^\/<[\w%$*?]+>$/),
                                seq(reg(/^\/<[\w%$*]+$/), tok(Dash), reg(/^[\w%$*]+>$/)));

    return altPrio(seq(name, tok(StaticArrow), AttributeName, chain),
                   seq(altPrio(name, fieldSymbol), chain));
  }
}
