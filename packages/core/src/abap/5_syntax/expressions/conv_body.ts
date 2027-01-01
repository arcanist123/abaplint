import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {Let} from "./let";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {VoidType} from "../../types/basic";
import {TypeUtils} from "../_type_utils";
import {hasRuntimeLength} from "../_substring_parameter";

export class ConvBody {
  /** the type of the operand, undefined if it is not compared with the target type statically */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, targetType?: AbstractType): AbstractType | undefined {
    let scoped = false;
    const l = node.findDirectExpression(Expressions.Let);
    if (l) {
      scoped = Let.runSyntax(l, input);
    }

    const s = node.findDirectExpression(Expressions.Source);
    if (s === undefined) {
      const message = "ConvBody, no source found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    checkParenthesizedOperand(s, input);
    let sourceType = Source.runSyntax(s, input, targetType);
    // The length of "txt+1(len)" is only known at runtime, so it fits every type but a reference. A generic type takes the type
    // of the operand. Before the scope of LET is closed, the offset or length can be declared there
    if (targetType !== undefined
        && targetType.isGeneric() === false
        && TypeUtils.isReference(targetType) === false
        && hasRuntimeLength(s, input, {tableExpression: true})) {
      sourceType = undefined;
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return sourceType;
  }
}
