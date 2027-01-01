import {seq, optPrio, star, tok, Expression, altPrio} from "../combi";
import {AttributeName, ClassName, SourceField, SourceFieldSymbol, TableExpression, ComponentName, FieldOffset, FieldLength, TableBody, Dereference} from ".";
import {AssociationName, InstanceArrow, StaticArrow, Dash, DashW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {dynAttr, dynComp} from "./_dynamic_access";

/** negative: see FieldOffset, for the offset and length at the end of the chain */
export class FieldChain extends Expression {
  private readonly options: {negative?: boolean};

  public constructor(options: {negative?: boolean} = {}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {

    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), optPrio(ComponentName));

    const chain = star(altPrio(
      Dereference,
      dynAttr(),
      attr,
      dynComp(optPrio(FieldOffset), optPrio(FieldLength)),
      comp,
      tok(AssociationName),
      TableExpression));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(clas, SourceField, SourceFieldSymbol);

    const offset = optPrio(new FieldOffset(this.options));
    const length = optPrio(new FieldLength(this.options));
    const after = altPrio(tok(DashW), seq(optPrio(TableBody), offset, length));

    const ret = seq(start, chain, after);

    return ret;
  }
}
