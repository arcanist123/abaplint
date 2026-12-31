import {seq, altPrio, optPrio, starPrio, tok, Expression} from "../combi";
import {ClassName, ComponentName, Dereference, FieldLength, FieldOffset, SourceField, SourceFieldSymbol} from ".";
import {StaticArrow, Dash, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";

/** a host variable with a dereferencing or with an offset or length at the end, all others are a SimpleFieldChain2.
 * Unlike in a FieldChain, table expressions and dynamic components are not possible */
export class SQLHostChain extends Expression {
  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(clas, SourceField, SourceFieldSymbol);

    const substring = altPrio(seq(FieldOffset, optPrio(FieldLength)), FieldLength);
    const dereferenced = seq(Dereference, starPrio(altPrio(Dereference, attr, comp)), optPrio(substring));

    return seq(start, starPrio(altPrio(attr, comp)), altPrio(dereferenced, substring));
  }
}
