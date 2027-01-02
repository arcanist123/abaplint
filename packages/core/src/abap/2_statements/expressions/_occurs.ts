import {seq, altPrio} from "../combi";
import {Integer, ConcatenatedConstant, ConstantString, FieldChain} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** the number behind OCCURS in a declaration, a literal or a constant */
export function occurs(): IStatementRunnable {
  return seq("OCCURS", altPrio(Integer, ConcatenatedConstant, ConstantString, FieldChain));
}
