import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {WriteOffsetLength} from "../expressions/write_offset_length";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class Uline implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const offsetLength = node.findDirectExpression(Expressions.WriteOffsetLength);
    if (offsetLength) {
      WriteOffsetLength.runSyntax(offsetLength, input);
    }
  }
}
