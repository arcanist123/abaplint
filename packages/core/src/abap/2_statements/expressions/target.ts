import {seq, optPrio, tok, starPrio, altPrio, Expression} from "../combi";
import {TargetField, TargetFieldSymbol, NewObject, InlineData, InlineFS, TableExpression, FieldOffset, FieldLength, TableBody, ClassName, Cast, ComponentName} from ".";
import {InstanceArrow, StaticArrow, Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";
import {Dereference} from "./dereference";
import {dynAttr, dynComp} from "./_dynamic_access";

/** writeTo: the target of WRITE TO, the offset and length at the end can be negative numbers, see FieldOffset, and can be behind
 * the table body, "WRITE c TO itab[]+1(1) INDEX 1" */
export class Target extends Expression {
  private readonly writeTo: boolean;

  public constructor(options: {writeTo?: boolean} = {}) {
    super();
    this.writeTo = options.writeTo === true;
  }

  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const something = starPrio(altPrio(Dereference, dynAttr(), attr, dynComp(), comp, TableExpression));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(Cast, NewObject, clas, TargetField, TargetFieldSymbol);

    const negative = this.writeTo;
    const fields = seq(optPrio(new FieldOffset({negative})), optPrio(new FieldLength({negative})));

    const optional = this.writeTo ? seq(optPrio(TableBody), fields) : altPrio(TableBody, fields);

    return altPrio(InlineData, InlineFS, seq(start, something, optional));
  }
}
