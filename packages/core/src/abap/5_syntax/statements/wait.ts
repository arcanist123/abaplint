import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {StatementSyntax} from "../_statement_syntax";
import {Cond} from "../expressions/cond";
import {FloatType} from "../../types/basic";
import {SyntaxInput} from "../_syntax_input";

export class Wait implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      // UP TO is the only addition with a source, the number of seconds is of type f
      Source.runSyntax(s, input, new FloatType());
    }

    for (const t of node.findDirectExpressions(Expressions.Cond)) {
      Cond.runSyntax(t, input);
    }

  }
}