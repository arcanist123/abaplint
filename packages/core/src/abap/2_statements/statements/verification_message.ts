import {IStatement} from "./_statement";
import {verNotLang, seq, opt, per} from "../combi";
import {Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class VerificationMessage implements IStatement {

  public getMatcher(): IStatementRunnable {

    const priority = seq("PRIORITY", Source);

    const responsible = seq("RESPONSIBLE", Source);
    const mail = seq("MAIL", Source);
    const object = seq("OBJECT", Source, Source);

    const ret = seq("VERIFICATION-MESSAGE", Source, Source, opt(per(priority, responsible, mail, object)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
