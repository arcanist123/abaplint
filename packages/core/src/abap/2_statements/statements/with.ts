import {IStatement} from "./_statement";
import {seq, ver, verNotLang, AlsoIn} from "../combi";
import {Release, LanguageVersion} from "../../../version";
import {Select} from "../expressions";
import {commonTableExpressions} from "../expressions/_common_table_expressions";
import {IStatementRunnable} from "../statement_runnable";

export class With implements IStatement {

  public getMatcher(): IStatementRunnable {
    return verNotLang(LanguageVersion.KeyUser, ver(Release.v751, seq("WITH", commonTableExpressions(), Select), {also: AlsoIn.OpenABAP}));
  }

}