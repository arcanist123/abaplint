import {seq, altPrio, optPrio, per, ver, AlsoIn, verNotLang} from "../combi";
import {SQLFieldList, SQLFrom, SQLCond, SQLClient, DatabaseConnection,
  SQLOrderBy, SQLHaving, SQLForAllEntries, SQLHints, SQLFields,
  SQLIntoList, SQLIntoTable, SQLOptions, SQLPrivilegedAccess, SQLPackageSize,
  SQLBypassingBuffer, SQLExtendedResult, SQLCreating} from ".";
import {Release, LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {SQLGroupBy} from "./sql_group_by";
import {SQLIntoStructure} from "./sql_into_structure";
import {SQLOffset} from "./sql_offset";
import {SQLUpTo} from "./sql_up_to";

/** each clause at most once, in any order */
function anyOrder(clauses: readonly IStatementRunnable[]): IStatementRunnable {
  return optPrio(clauses.length === 1 ? clauses[0] : per(clauses[0], clauses[1], ...clauses.slice(2)));
}

/** BYPASSING BUFFER and CONNECTION, and the other clauses that can be between them, such as UP TO */
function bufferAndConnection(...others: IStatementRunnable[]): IStatementRunnable {
  return anyOrder([new SQLBypassingBuffer(), verNotLang(LanguageVersion.KeyUser, DatabaseConnection), ...others]);
}

/** BYPASSING BUFFER and CONNECTION are possible in front of each of the clauses, in any order, but each of them only once in total */
function bufferAndConnectionInFrontOf(...clauses: IStatementRunnable[]): IStatementRunnable {
  const build = (additions: readonly IStatementRunnable[], parts: readonly IStatementRunnable[]): IStatementRunnable => {
    const [part, ...next] = parts;
    const withoutAddition = next.length === 0 ? part : seq(part, build(additions, next));
    return additions.reduceRight((other, addition) =>
      altPrio(seq(addition, build(additions.filter(a => a !== addition), parts)), other), withoutAddition);
  };
  return build([new SQLBypassingBuffer(), verNotLang(LanguageVersion.KeyUser, DatabaseConnection)], clauses);
}

/** Behind the target of a trailing INTO there is either OPTIONS or the obsolete additions, PRIVILEGED ACCESS is the first of them.
 * The other clauses, such as UP TO, are in front of OPTIONS, or in any order with BYPASSING BUFFER and CONNECTION */
export function additionsBehindInto(...others: IStatementRunnable[]): IStatementRunnable {
  const options = others.length === 0 ? new SQLOptions() : seq(anyOrder(others), SQLOptions);
  return altPrio(options, seq(optPrio(ver(Release.v758, SQLPrivilegedAccess)), bufferAndConnection(...others)));
}

/** allowForUpdate: FOR UPDATE [NOWAIT] is possible at the end, it is either there or directly behind SINGLE */
export function buildSelectSingleCore(allowInto = false, allowForUpdate = false): IStatementRunnable {
  const where = seq("WHERE", SQLCond);
  const sqlFields = ver(Release.v750, SQLFields, {also: AlsoIn.OpenABAP});
  const privileged = ver(Release.v758, SQLPrivilegedAccess);
  const fieldList = optPrio(SQLFieldList);
  const extResult = optPrio(ver(Release.v766, SQLExtendedResult));
  const creating = optPrio(ver(Release.v750, SQLCreating));

  const client = optPrio(SQLClient);
  const byp = optPrio(SQLBypassingBuffer);
  const conn = optPrio(verNotLang(LanguageVersion.KeyUser, DatabaseConnection));
  const whereClause = optPrio(where);
  const groupHaving = seq(optPrio(SQLGroupBy), optPrio(SQLHaving));
  const trailingOpts = seq(conn, optPrio(SQLHints), optPrio(privileged), optPrio(SQLOptions));

  const intoSingle = seq(altPrio(SQLIntoStructure, SQLIntoList), extResult, creating);

  if (!allowInto) {
    const singleBody = seq(SQLFrom, client, byp, whereClause, groupHaving, trailingOpts);
    return seq(fieldList, singleBody);
  }

  const trailingInto = seq(intoSingle, additionsBehindInto());

  const afterWhere = seq(groupHaving, trailingOpts, optPrio(trailingInto));
  let whereAndInto = seq(whereClause, afterWhere);
  if (allowForUpdate) {
    // needs WHERE and a trailing INTO, and excludes GROUP BY and HAVING. Only OPTIONS can follow
    const forUpdate = ver(Release.v757, verNotLang(LanguageVersion.KeyUser, seq("FOR UPDATE", optPrio("NOWAIT"))));
    const intoForUpdate = seq(optPrio(SQLHints), intoSingle, optPrio(privileged), bufferAndConnection(), forUpdate, optPrio(SQLOptions));
    whereAndInto = altPrio(seq(where, altPrio(intoForUpdate, afterWhere)), afterWhere);
  }

  // INTO directly behind FROM: the other clauses can follow, or it is a trailing INTO without WHERE
  const afterEarlyInto = altPrio(
    seq(privileged, bufferAndConnection()),
    seq(per(SQLBypassingBuffer, verNotLang(LanguageVersion.KeyUser, DatabaseConnection)),
        whereClause, groupHaving, optPrio(SQLHints), optPrio(SQLOptions)),
    seq(whereClause, groupHaving, trailingOpts));

  const from = seq(SQLFrom, client);
  const singleAfterFrom = bufferAndConnectionInFrontOf(from, altPrio(
    seq(intoSingle, afterEarlyInto),
    seq(optPrio(sqlFields), whereAndInto),
  ));
  const singleIntoBeforeFrom = bufferAndConnectionInFrontOf(intoSingle, from, seq(whereClause, groupHaving, trailingOpts));

  return seq(fieldList, altPrio(singleIntoBeforeFrom, singleAfterFrom));
}

export function buildSelectCore(allowInto = false, allowOrderBy = true): IStatementRunnable {
  const where = seq("WHERE", SQLCond);
  const offset = ver(Release.v751, SQLOffset, {also: AlsoIn.OpenABAP});
  const sqlFields = ver(Release.v750, SQLFields, {also: AlsoIn.OpenABAP});
  const privileged = ver(Release.v758, SQLPrivilegedAccess);
  const fieldList = optPrio(SQLFieldList);
  const extResult = optPrio(ver(Release.v766, SQLExtendedResult));
  const creating = optPrio(ver(Release.v750, SQLCreating));

  const client = optPrio(SQLClient);
  const byp = optPrio(SQLBypassingBuffer);
  const conn = optPrio(verNotLang(LanguageVersion.KeyUser, DatabaseConnection));
  const fae = optPrio(SQLForAllEntries);
  const whereClause = optPrio(where);
  const groupHaving = seq(optPrio(SQLGroupBy), optPrio(SQLHaving));
  // UP TO and OFFSET are not allowed directly after ORDER BY, they go before it or after a trailing INTO
  const orderBy: IStatementRunnable[] = allowOrderBy ? [optPrio(SQLOrderBy)] : [];
  const trailingOpts = seq(conn, optPrio(SQLHints), optPrio(privileged), optPrio(SQLOptions));

  const intoSingle = seq(altPrio(SQLIntoStructure, SQLIntoList), extResult, creating);
  const intoForPackSize = seq(SQLIntoTable, extResult, creating);

  if (!allowInto) {
    const afterFromNoInto = seq(
      SQLFrom, client, byp,
      seq(optPrio(sqlFields), fae, whereClause, groupHaving, ...orderBy, trailingOpts),
    );
    return altPrio(
      seq("SINGLE", buildSelectSingleCore(false)),
      seq(optPrio("DISTINCT"), fieldList, byp, afterFromNoInto),
    );
  }

  const upTo = new SQLUpTo();
  const packageSize = new SQLPackageSize();
  // in front of WHERE these can be at any position, PACKAGE SIZE only behind the target if that is a table
  const early = bufferAndConnection(upTo, packageSize);

  const trailingInto = optPrio(altPrio(
    seq(intoForPackSize, additionsBehindInto(upTo, offset, packageSize), optPrio(SQLOrderBy)),
    seq(intoSingle, additionsBehindInto(upTo, offset)),
  ));

  // INTO directly behind FROM: the other clauses can follow, or it is a trailing INTO without WHERE
  const tableAdditions = bufferAndConnection(upTo, offset, packageSize);
  const singleAdditions = bufferAndConnection(upTo, offset);
  const clauses = seq(whereClause, groupHaving, ...orderBy, trailingOpts);

  const afterFromWithInto = seq(
    optPrio(SQLFrom), client, early,
    altPrio(
      seq(intoForPackSize, altPrio(seq(privileged, tableAdditions),
                                   seq(tableAdditions, fae, clauses))),
      seq(intoSingle, altPrio(seq(privileged, singleAdditions),
                              seq(singleAdditions, fae, clauses))),
      seq(optPrio(sqlFields), fae, clauses, trailingInto),
    ),
  );

  const intoThenFrom = altPrio(seq(intoForPackSize, early), seq(intoSingle, bufferAndConnection(upTo)));

  const nonSingleBody = seq(optPrio("DISTINCT"), fieldList, early, optPrio(intoThenFrom), afterFromWithInto);

  return altPrio(
    seq("SINGLE", buildSelectSingleCore(true)),
    nonSingleBody,
  );
}
