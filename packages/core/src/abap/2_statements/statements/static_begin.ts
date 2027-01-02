import {IStatement} from "./_statement";
import {seq, opt} from "../combi";
import {DefinitionName} from "../expressions";
import {occurs} from "../expressions/_occurs";
import {IStatementRunnable} from "../statement_runnable";

export class StaticBegin implements IStatement {

  public getMatcher(): IStatementRunnable {
    const ret = seq("STATICS",
                    "BEGIN OF",
                    DefinitionName,
                    opt(occurs()));

    return ret;
  }

}