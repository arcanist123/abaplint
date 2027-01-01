import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {Dynamic} from "../expressions/dynamic";
import {SyntaxInput} from "../_syntax_input";
import {ignoreSubstringBounds} from "../expressions/_substring";

export class Submit implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.SimpleSource4)) {
      Source.runSyntax(s, input);
    }

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      Target.runSyntax(t, input);
    }

    for (const t of node.findDirectExpressions(Expressions.Dynamic)) {
      // with a length nothing is compared with the field, while an offset alone, "(name+12)", has to be inside of it
      const chain = t.findDirectExpression(Expressions.FieldChain);
      const hasLength = chain?.findDirectExpression(Expressions.FieldLength) !== undefined;
      Dynamic.runSyntax(t, chain && hasLength ? ignoreSubstringBounds(input, chain) : input);
    }

  }
}