import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {Select} from "./select";
import {SQLHostVariables} from "./sql_host_variables";
import {SQLSetOpGroup} from "./sql_set_op_group";

const SUBQUERY = [Expressions.SQLSetOpGroup, Expressions.SQLOrderedSubquery];

export class SQLCompareList {

  public static runSyntax(node: ExpressionNode, input: SyntaxInput): void {
    for (const list of node.findDirectExpressions(Expressions.SQLOperandList)) {
      SQLHostVariables.runSyntax(list, input);
    }
    this.checkRightSide(node, input);
  }

  /** the subquery and the number of columns, but not the host variables of the lists */
  public static checkRightSide(node: ExpressionNode, input: SyntaxInput): void {
    const [left, ...rows] = node.findDirectExpressions(Expressions.SQLOperandList)
      .map(list => ({list, count: list.findDirectExpressions(Expressions.SQLOperand).length}));

    for (const row of rows) {
      if (row.count !== left.count) {
        this.reportCount(row.list, row.count, left.count, input);
      }
    }

    const subquery = node.findDirectExpressionsMulti(SUBQUERY)[0];
    if (subquery) {
      SQLSetOpGroup.runSyntax(subquery, input);
      const columns = this.findColumns(subquery);
      const count = columns?.length;
      if (columns?.some(c => /(^|~)\*$/.test(c))) {
        const message = "SELECT * is not possible in a subquery that is compared with several operands";
        input.issues.push(syntaxIssue(input, subquery.getFirstToken(), message));
      } else if (count !== undefined && count !== left.count) {
        this.reportCount(subquery, count, left.count, input);
      }
    }
  }

  /** the columns of an unqualified name directly on the left side, in upper case */
  public static findFieldNames(node: ExpressionNode): string[] {
    const operands = node.findDirectExpression(Expressions.SQLOperandList)?.findDirectExpressions(Expressions.SQLOperand) || [];
    return operands.flatMap(o => o.findDirectExpressions(Expressions.SQLFieldName)).map(f => f.concatTokens().toUpperCase());
  }

  /** the SELECT list of the subquery, undefined if it is dynamic */
  private static findColumns(subquery: ExpressionNode): string[] | undefined {
    let query = subquery;
    while (query.findDirectExpression(Expressions.SQLFrom) === undefined) {
      const inner = query.findDirectExpressionsMulti(SUBQUERY)[0];
      if (inner === undefined) {
        return undefined;
      }
      query = inner;
    }
    if (query.findFirstExpression(Expressions.SQLFieldList)?.findDirectExpression(Expressions.Dynamic)) {
      return undefined;
    }
    const fields = Select.findFields(query);
    // the complete list is one field if the kind of its fields is not known
    const known = fields.length > 0 && (fields[0].code === "*" || !(fields[0].expression.get() instanceof Expressions.SQLFieldList));
    return known ? fields.map(f => f.code) : undefined;
  }

  private static reportCount(node: ExpressionNode, count: number, expected: number, input: SyntaxInput): void {
    const message = `${count} columns on the right side, but ${expected} on the left side`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
  }

}
