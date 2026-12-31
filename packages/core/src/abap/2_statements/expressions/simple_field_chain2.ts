import {seq, altPrio, tok, Expression, star, starPrio} from "../combi";
import {ClassName, ComponentName, Dereference, SourceField, SourceFieldSymbol} from ".";
import {StaticArrow, Dash, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";

/** dereference: a dereferenced data reference is possible, in declarations it is not */
export class SimpleFieldChain2 extends Expression {
  private readonly options: {dereference: boolean};

  public constructor(options = {dereference: false}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const chain = star(altPrio(attr, comp));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(clas, SourceField, SourceFieldSymbol);

    const ret = seq(start, chain);
    if (this.options.dereference === false) {
      return ret;
    }

    const dereferenced = seq(start,
                             starPrio(altPrio(attr, comp)),
                             Dereference,
                             starPrio(altPrio(Dereference, attr, comp)));

    return altPrio(dereferenced, ret);
  }
}