import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFS} from "./inline_fs";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class FSTarget {
  /** genericLength: the type is c, n, x or p without a length, see InlineFS */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, type: AbstractType | undefined, genericLength = false): void {

    const inlinefs = node?.findDirectExpression(Expressions.InlineFS);
    if (inlinefs) {
      InlineFS.runSyntax(inlinefs, input, type, genericLength);
    }

    const target = node?.findDirectExpression(Expressions.TargetFieldSymbol);
    if (target) {
      const token = target.getFirstToken();
      // the name can contain a dash, eg. "<data-foo>"
      const name = target.findDirectExpression(Expressions.FieldSymbol)?.concatTokens().replace(/ /g, "") ?? token.getStr();
      const found = input.scope.findVariable(name);
      if (found === undefined) {
        const message = `"${name}" not found, FSTarget`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      input.scope.addReference(token, found, ReferenceType.DataWriteReference, input.filename);
    }

  }
}