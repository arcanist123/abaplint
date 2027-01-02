import {Dash} from "../../1_lexer/tokens";
import {altPrio, regex as reg, Expression, seq, starPrio, tok} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class SQLAsName extends Expression {
  public getRunnable(): IStatementRunnable {
// todo, below allows too much?
    const name = reg(/^[&_!]?\*?\w*(\/\w+\/)?\d*[a-zA-Z_%\$][\w\*%\$\?]*(~\w+)?$/);
    // only digits, "n AS 1", also as a part of the name, "n AS a-1"
    const digits = reg(/^!?(\/\w+\/)?\d{1,30}$/);
    const field = altPrio(name, digits);

    return seq(field, starPrio(seq(tok(Dash), field)));
  }
}