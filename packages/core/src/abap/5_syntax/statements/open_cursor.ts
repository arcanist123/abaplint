import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {IntegerType} from "../../types/basic";
import {Dynamic} from "../expressions/dynamic";
import {InlineData} from "../expressions/inline_data";
import {Target} from "../expressions/target";
import {SQLHostVariables} from "../expressions/sql_host_variables";
import {SQLSource} from "../expressions/sql_source";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

const ADDITIONS = [Expressions.SQLPrivilegedAccess, Expressions.SQLBypassingBuffer, Expressions.DatabaseConnection,
  Expressions.SQLUpTo, Expressions.SQLOffset, Expressions.SQLOptions];

/** without "@" at the cursor only these are possible, directly behind FROM */
const CLASSIC = [Expressions.SQLBypassingBuffer, Expressions.DatabaseConnection, Expressions.SQLUpTo];

export class OpenCursor implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    const target = node.findDirectExpression(Expressions.SQLTarget);
    const inline = target?.findDirectExpression(Expressions.Target)?.findDirectExpression(Expressions.InlineData);
    if (inline) {
      InlineData.runSyntax(inline, input, IntegerType.get({qualifiedName: "CURSOR", ddicName: "CURSOR"}));
    }
    for (const t of node.findAllExpressions(Expressions.Target)) {
      if (inline === undefined || t.findDirectExpression(Expressions.InlineData) !== inline) {
        Target.runSyntax(t, input);
      }
    }

    const ctes = node.findDirectExpressions(Expressions.SelectCTE);
    for (const c of ctes) {
      SQLHostVariables.runSyntax(c, input);
    }

    const query = node.findDirectExpression(Expressions.Dynamic);
    if (query) {
      Dynamic.runSyntax(query, input);
    }

    const outer = node.findDirectExpression(Expressions.Select);
    // the select expression can be wrapped
    const select = outer?.findDirectExpression(Expressions.Select) ?? outer;

    // the additions at the end are in the query, in the last query of UNION, or behind the query
    const lastSetOp = select?.findDirectExpressions(Expressions.SQLSetOp).slice(-1)[0] as ExpressionNode | undefined;
    const inQuery = [...select?.findDirectExpressionsMulti(ADDITIONS) ?? [], ...lastSetOp?.findDirectExpressionsMulti(ADDITIONS) ?? []];
    const behind = node.findDirectExpressionsMulti(ADDITIONS);

    for (const addition of [...inQuery, ...behind]) {
      for (const s of addition.findDirectExpressions(Expressions.SQLSource)) {
        SQLSource.runSyntax(s, input);
      }
      if (addition.get() instanceof Expressions.DatabaseConnection || addition.get() instanceof Expressions.SQLOptions) {
        SQLHostVariables.runSyntax(addition, input);
      }
    }

    const escaped = target?.getFirstToken().getStr() === "@";
    if (target && escaped === false && (ctes.length > 0 || query)) {
      const message = `OPEN CURSOR: "@" is missing in front of "${target.concatTokens()}"`;
      input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
      return;
    } else if (select === undefined) {
      return; // the query is dynamic, the positions of the additions are checked by the parser
    }

    const wrong = behind.find(b => (escaped === false && this.isPossibleClassic(b, select) === false)
      || this.isPossible(b, inQuery, select, lastSetOp !== undefined) === false);
    if (wrong) {
      const message = `OPEN CURSOR: "${wrong.concatTokens()}" is not possible at this position`;
      input.issues.push(syntaxIssue(input, wrong.getFirstToken(), message));
    }
  }

  private isPossibleClassic(addition: ExpressionNode, select: ExpressionNode): boolean {
    if (addition.get() instanceof Expressions.SQLPrivilegedAccess) {
      return true; // WITH PRIVILEGED ACCESS
    }
    const children = select.getChildren();
    const from = children.findIndex(c => c.get() instanceof Expressions.SQLFrom);
    const behindFrom = [...children.slice(from + 1), addition];
    return behindFrom.every(c => [...CLASSIC, Expressions.SQLClient].some(e => c.get() instanceof e));
  }

  /** the parser takes the additions behind the query without a look at those in the query */
  private isPossible(addition: ExpressionNode, inQuery: readonly ExpressionNode[], select: ExpressionNode, setOp: boolean): boolean {
    const type = addition.get();
    const has = (e: new () => unknown) => inQuery.some(q => q.get() instanceof e);
    const bufferOrConnection = has(Expressions.SQLBypassingBuffer) || has(Expressions.DatabaseConnection);

    if (setOp && (type instanceof Expressions.SQLUpTo || type instanceof Expressions.SQLOffset)) {
      return false;
    } else if (type instanceof Expressions.SQLOffset && select.findDirectExpression(Expressions.SQLOrderBy) === undefined) {
      return false;
    } else if (has(Expressions.SQLOptions) || inQuery.some(q => q.get().constructor === type.constructor)) {
      // nothing is possible behind OPTIONS, and each addition only once
      return false;
    } else if (has(Expressions.SQLPrivilegedAccess) && bufferOrConnection) {
      // PRIVILEGED ACCESS is the first one, in the query it is behind the others
      return false;
    } else if (type instanceof Expressions.SQLOptions) {
      return bufferOrConnection === false && has(Expressions.SQLPrivilegedAccess) === false;
    } else if (type instanceof Expressions.SQLPrivilegedAccess) {
      return true; // WITH PRIVILEGED ACCESS
    }

    // either all are in front of WHERE, GROUP BY and ORDER BY, or all at the end
    const clauses = select.findDirectExpressionsMulti([Expressions.SQLCond, Expressions.SQLGroupBy, Expressions.SQLOrderBy]);
    const clause = clauses[0]?.getFirstToken().getStart();
    return clause === undefined || inQuery.some(q => q.getFirstToken().getStart().isBefore(clause)) === false;
  }
}
