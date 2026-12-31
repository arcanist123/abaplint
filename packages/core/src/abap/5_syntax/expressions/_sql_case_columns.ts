import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {StructureType} from "../../types/basic";
import {SyntaxInput} from "../_syntax_input";
import {DatabaseTableSource} from "./database_table";

/** the columns without a prefix on the right side of a comparison in the condition of CASE, "CASE WHEN n > m". They are
 *  parsed like host variables, as in WHERE, where a name without a prefix is one. A name that is not a column is not
 *  part of the result, but only if all sources of the statement are known */
export function findColumnsInCase(node: ExpressionNode | StatementNode, tables: DatabaseTableSource[],
                                  input: SyntaxInput): ReadonlySet<ExpressionNode> {
  const ret = new Set<ExpressionNode>();
  for (const compare of node.findAllExpressionsRecursive(Expressions.SQLCompare)) {
    // LIKE takes no column
    if ((compare.get() as Expressions.SQLCompare).inCase === false || compare.findDirectTokenByText("LIKE")) {
      continue;
    }
    for (const source of compare.findDirectExpressions(Expressions.SQLSource)) {
      const name = source.getFirstChild();
      if (name instanceof ExpressionNode
          && name.get() instanceof Expressions.SimpleSource3
          && name.findDirectExpression(Expressions.FieldChain)?.getChildren().length === 1) {
        ret.add(name);
      }
    }
  }
  if (ret.size === 0) {
    return ret;
  }

  const types = tables.map(t => t?.parseType(input.scope.getRegistry()));
  if (types.length === 0
      || types.some(t => !(t instanceof StructureType))
      || node.findAllExpressionsRecursive(Expressions.SQLFromSource).length > types.length) {
    return ret;
  }
  const names = new Set(node.findAllExpressionsRecursive(Expressions.SQLAsName).map(a => a.concatTokens().toUpperCase()));
  for (const name of ret) {
    const upper = name.concatTokens().toUpperCase();
    if (names.has(upper) === false && types.some(t => (t as StructureType).getComponentByName(upper)) === false) {
      ret.delete(name);
    }
  }
  return ret;
}
