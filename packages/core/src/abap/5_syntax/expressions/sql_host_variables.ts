import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {Dynamic} from "./dynamic";
import {FieldChain} from "./field_chain";
import {Source} from "./source";

export class SQLHostVariables {

  /** the host variables and the names in parentheses of a select that is not checked itself, the common table expression
   * of WITH and the select behind UNION, and of MERGE. Expressions of the type "checked" are skipped, they are checked elsewhere */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, checked?: new () => Expressions.Select | Expressions.SQLCompare): void {
    let host = false;
    for (const child of node.getChildren()) {
      const type = child.get();
      if (!(child instanceof ExpressionNode)) {
        // "@name" or "@( expression )"
        const token = child.concatTokens();
        host = token === "@" || (host && token === "(");
        continue;
      } else if (checked !== undefined && type instanceof checked) {
        // skip
      } else if (type instanceof Expressions.Dynamic) {
        Dynamic.runSyntax(child, input);
      } else if (host && type instanceof Expressions.SimpleFieldChain2) {
        FieldChain.runSyntax(child, input, ReferenceType.DataReadReference);
      } else if (host) {
        Source.runSyntax(child, input);
      } else {
        this.runSyntax(child, input, checked);
      }
      host = false;
    }
  }

  /** the host variables of calculations in conditions, "( n + @i ) * 2 > 5", for statements that look at the sources themselves */
  public static runCalculations(node: StatementNode, input: SyntaxInput): void {
    const sources = [Expressions.SimpleFieldChain2, Expressions.SimpleSource3, Expressions.Source];
    const chains = new Set<ExpressionNode>();
    // the operand of CASE and the values behind WHEN are calculations too, "CASE n + @i WHEN @j THEN"
    for (const parent of [...node.findAllExpressionsRecursive(Expressions.SQLCompare),
      ...node.findAllExpressionsRecursive(Expressions.SQLCase)]) {
      for (const chain of [...parent.findDirectExpressions(Expressions.SimpleFieldChain2),
        ...parent.findDirectExpressions(Expressions.SQLParenCalculation).flatMap(p => p.findAllExpressionsMulti(sources))]) {
        if (chain.get() instanceof Expressions.SimpleFieldChain2) {
          chains.add(chain);
        }
      }
    }
    for (const chain of chains) {
      FieldChain.runSyntax(chain, input, ReferenceType.DataReadReference);
    }
  }

}
