import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {StatementSyntax} from "../_statement_syntax";
import {Target} from "../expressions/target";
import {TypeUtils} from "../_type_utils";
import {runSources} from "../_operand_position";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class SetBit implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    runSources(node, ["BIT", "TO"], input);

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      const typ = Target.runSyntax(t, input);
      if (typ && new TypeUtils(input.scope).isCharOrByteLike(typ, true) === false) {
        const message = "Input must be byte-like";
        input.issues.push(syntaxIssue(input, t.getFirstToken(), message));
        return;
      }
    }
  }
}