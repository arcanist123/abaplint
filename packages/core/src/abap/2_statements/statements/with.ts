import {IStatement} from "./_statement";
import {seq, ver, tok, star, optPrio, altPrio, verNotLang, AlsoIn} from "../combi";
import {Release, LanguageVersion} from "../../../version";
import {Select, SelectCTE, WithName, WithDynamic, SQLCTEAssociations, SQLCTEHierarchy} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";

export class With implements IStatement {

  public getMatcher(): IStatementRunnable {
    const exposing = optPrio(seq("WITH", altPrio(new SQLCTEHierarchy(), SQLCTEAssociations)));
    const cte = seq(WithName, "AS", tok(WParenLeftW), SelectCTE, tok(WParenRightW), exposing);
    const queries = verNotLang(LanguageVersion.KeyUser,
                               ver(Release.v751, seq(cte, star(seq(",", cte)), Select), {also: AlsoIn.OpenABAP}));
    return seq("WITH", altPrio(WithDynamic, queries));
  }

}