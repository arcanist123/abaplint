import {IStatement} from "./_statement";
import {verNotLang, str, seq, opt, per} from "../combi";
import {Source, ReportName, MessageClass} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {staticLength} from "../expressions/_static_substring";

export class Program implements IStatement {

  public getMatcher(): IStatementRunnable {
    const message = seq("MESSAGE-ID", MessageClass);
    const size = seq("LINE-SIZE", Source);
    const heading = str("NO STANDARD PAGE HEADING");
    const line = seq("LINE-COUNT", Source, opt(staticLength()));
    const options = per(message, size, heading, line);

    const ret = seq("PROGRAM", opt(ReportName), opt(options));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
