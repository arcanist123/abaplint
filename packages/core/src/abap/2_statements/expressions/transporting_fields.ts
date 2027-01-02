import {seq, opt, plus, failStar, alt, altPrio, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Dynamic} from "./dynamic";
import {FieldSub} from "./field_sub";
import {staticLength, staticOffset} from "./_static_substring";

export class TransportingFields extends Expression {
  public getRunnable(): IStatementRunnable {
    const fields = plus(alt(seq("INTO", failStar()), seq(FieldSub, opt(staticOffset()), opt(staticLength()))));
    return altPrio(Dynamic, fields);
  }
}