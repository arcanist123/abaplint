import {seq, Expression, altPrio, optPrio, plusPrio, ver, AlsoIn, verNotLang} from "../combi";
import {SQLIntoTable, SQLOrderBy, SQLIntoList, SQLSetOp, SQLExtendedResult, SQLPackageSize} from ".";
import {Release, LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {SQLIntoStructure} from "./sql_into_structure";
import {additionsBehindInto, buildSelectCore, buildSelectSingleCore} from "./_select_core";

export class Select extends Expression {
  public getRunnable(): IStatementRunnable {
    const extResult = optPrio(ver(Release.v766, SQLExtendedResult));
    // the target of UNION, UP TO and OFFSET are not possible behind it, and PACKAGE SIZE only for a table
    const into = altPrio(
      seq(SQLIntoTable, extResult, additionsBehindInto(new SQLPackageSize())),
      seq(altPrio(SQLIntoStructure, SQLIntoList), extResult, additionsBehindInto()),
    );

    const standalone = altPrio(
      seq("SINGLE", altPrio(
        seq(verNotLang(LanguageVersion.KeyUser, "FOR UPDATE"), buildSelectSingleCore(true)),
        buildSelectSingleCore(true, true),
      )),
      buildSelectCore(true),
    );

    const unionTail = ver(Release.v750, plusPrio(SQLSetOp), {also: AlsoIn.OpenABAP});
    const chained = seq(buildSelectCore(false, false), unionTail, optPrio(SQLOrderBy), optPrio(into));

    return seq("SELECT", altPrio(chained, standalone));
  }
}
