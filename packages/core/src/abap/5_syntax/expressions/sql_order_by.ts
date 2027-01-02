import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {SyntaxInput} from "../_syntax_input";
import {Dynamic} from "./dynamic";
import {SQLHostVariables} from "./sql_host_variables";

export class SQLOrderBy {

  public static runSyntax(node: ExpressionNode | StatementNode, input: SyntaxInput): void {
    const dyn = node.findDirectExpression(Expressions.Dynamic);
    if (dyn) {
      Dynamic.runSyntax(dyn, input);
    }
    // the conditions of CASE are checked with all others of the statement
    for (const c of node.findAllExpressions(Expressions.SQLCase)) {
      SQLHostVariables.runSyntax(c, input, Expressions.SQLCompare);
    }
  }

}