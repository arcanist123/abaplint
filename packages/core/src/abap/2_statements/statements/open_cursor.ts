import {IStatement} from "./_statement";
import {verNotLang, ver, seq, altPrio, optPrio, AlsoIn} from "../combi";
import {Dynamic, Select, SQLTarget, SQLPrivilegedAccess, SQLUpTo, SQLOffset} from "../expressions";
import {commonTableExpressions} from "../expressions/_common_table_expressions";
import {additionsBehindInto} from "../expressions/_select_core";
import {LanguageVersion, Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class OpenCursor implements IStatement {

  public getMatcher(): IStatementRunnable {
    const privileged = ver(Release.v752, seq("WITH", SQLPrivilegedAccess));
    const offset = ver(Release.v751, SQLOffset, {also: AlsoIn.OpenABAP});

    const additions = additionsBehindInto(new SQLUpTo(), offset);
    const ctes = verNotLang(LanguageVersion.KeyUser, ver(Release.v751, seq("WITH", commonTableExpressions()), {also: AlsoIn.OpenABAP}));

    // the data object in parentheses holds the query, with or without common table expressions
    const dynamic = verNotLang(LanguageVersion.KeyUser, ver(Release.v796, seq(Dynamic, additions)));

    // there is no target, the additions that are behind INTO in SELECT are at the end of the query.
    // Select takes the first ones of them if they are in the order CONNECTION, hints, PRIVILEGED ACCESS, OPTIONS
    const query = seq(optPrio(ctes), Select, optPrio(privileged), additions);

    const ret = seq("OPEN CURSOR",
                    optPrio("WITH HOLD"),
                    SQLTarget,
                    "FOR",
                    altPrio(dynamic, query));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
