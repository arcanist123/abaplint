import {seq, altPrio, tok, Expression, star, opt, optPrio} from "../combi";
import {ClassName, ComponentName, SourceField, SourceFieldSymbol} from ".";
import {StaticArrow, Dash, DashW, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";

export class SimpleFieldChain2 extends Expression {
  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), optPrio(ComponentName));

    const chain = star(altPrio(attr, comp));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(clas, SourceField, SourceFieldSymbol);

    // not optPrio, "@a- 1" in SQL is read as a subtraction
    const ret = seq(start, chain, opt(tok(DashW)));

    return ret;
  }
}