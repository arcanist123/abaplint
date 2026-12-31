import {IStatement} from "./_statement";
import {verNotLang, ver, seq, optPrio, AlsoIn} from "../combi";
import {Select, SQLTarget, SQLPrivilegedAccess, SQLUpTo, SQLOffset} from "../expressions";
import {additionsBehindInto} from "../expressions/_select_core";
import {LanguageVersion, Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class OpenCursor implements IStatement {

  public getMatcher(): IStatementRunnable {
    const privileged = ver(Release.v752, seq("WITH", SQLPrivilegedAccess));
    const offset = ver(Release.v751, SQLOffset, {also: AlsoIn.OpenABAP});

    // there is no target, the additions that are behind INTO in SELECT are at the end of the query.
    // Select takes the first ones of them if they are in the order CONNECTION, hints, PRIVILEGED ACCESS, OPTIONS
    const ret = seq("OPEN CURSOR",
                    optPrio("WITH HOLD"),
                    SQLTarget,
                    "FOR",
                    Select,
                    optPrio(privileged),
                    additionsBehindInto(new SQLUpTo(), offset));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
