import {altPrio, optPrio, per, seq, ver, verNotLang, Expression} from "../combi";
import {Dynamic, SQLCreating, SQLExtendedResult, SQLIntoList, SQLIntoTable, SQLOptions, SQLPackageSize} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion, Release} from "../../../version";
import {SQLIntoStructure} from "./sql_into_structure";
import {SQLOffset} from "./sql_offset";
import {SQLUpTo} from "./sql_up_to";

/** the dynamic form of WITH, the common table expressions and the main query are in the data object in parentheses */
export class WithDynamic extends Expression {
  public getRunnable(): IStatementRunnable {
    const into = seq(altPrio(SQLIntoTable, SQLIntoStructure, SQLIntoList),
                     optPrio(SQLExtendedResult),
                     optPrio(SQLCreating));

    return verNotLang(LanguageVersion.KeyUser, ver(Release.v796, seq(
      Dynamic,
      into,
      optPrio(per(SQLPackageSize, SQLUpTo, SQLOffset)),
      optPrio(SQLOptions))));
  }
}
