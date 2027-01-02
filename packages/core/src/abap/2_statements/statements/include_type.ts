import {IStatement} from "./_statement";
import {seq, opt, altPrio} from "../combi";
import * as Expressions from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class IncludeType implements IStatement {

  public getMatcher(): IStatementRunnable {
    const tas = seq("AS", Expressions.Field);

    const renaming = seq("RENAMING WITH SUFFIX", new Expressions.ComponentName(true));

    const ret = seq("INCLUDE",
                    altPrio(seq("TYPE", Expressions.TypeName),
                            seq("STRUCTURE", Expressions.IncludeStructureName)),
                    opt(tas),
                    opt(renaming));

    return ret;
  }

}