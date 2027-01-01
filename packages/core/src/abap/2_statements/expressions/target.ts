import {seq, optPrio, tok, starPrio, altPrio, Expression} from "../combi";
import {TargetField, TargetFieldSymbol, NewObject, InlineData, InlineFS, TableExpression, FieldOffset, FieldLength, TableBody, ClassName, Cast, ComponentName} from ".";
import {InstanceArrow, StaticArrow, Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";
import {Dereference} from "./dereference";
import {dynAttr, dynComp} from "./_dynamic_access";

/** negative: see FieldOffset, for the offset and length at the end of the target */
export class Target extends Expression {
  private readonly options: {negative?: boolean};

  public constructor(options: {negative?: boolean} = {}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const something = starPrio(altPrio(Dereference, dynAttr(), attr, dynComp(), comp, TableExpression));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(Cast, NewObject, clas, TargetField, TargetFieldSymbol);

    const fields = seq(optPrio(new FieldOffset(this.options)), optPrio(new FieldLength(this.options)));

    const optional = altPrio(TableBody, fields);

    return altPrio(InlineData, InlineFS, seq(start, something, optional));
  }
}
