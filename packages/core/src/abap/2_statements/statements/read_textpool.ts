import {IStatement} from "./_statement";
import {verNotLang, seq, per, altPrio} from "../combi";
import {SimpleTarget, DynamicAttributeTarget, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ReadTextpool implements IStatement {

  public getMatcher(): IStatementRunnable {
    const language = seq("LANGUAGE", Source);
    const into = seq("INTO", altPrio(DynamicAttributeTarget, SimpleTarget));
    const state = seq("STATE", Source);

    const ret = seq("READ TEXTPOOL",
                    Source,
                    per(into, language, state));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
