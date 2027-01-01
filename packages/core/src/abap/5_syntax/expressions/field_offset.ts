import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {constantNumber} from "../_constant_operand";
import {FieldChain} from "./field_chain";
import {checkOffsetLengthType} from "./field_length";

export class FieldOffset {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): number | undefined {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field) {
      const type = FieldChain.runSyntax(field, input, ReferenceType.DataReadReference);
      checkOffsetLengthType(type, field, input);
    }
    return this.value(node, input);
  }

  /** the offset given by a number or a constant, undefined for a variable. Negative for a number with a minus, "+-4" */
  public static value(node: ExpressionNode, input: SyntaxInput): number | undefined {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    return field ? constantNumber(field, input) : parseInt(node.concatTokens().substring(1), 10);
  }

  /** a number with a minus, which is only parsed in a few places, see the expression */
  public static isNegativeNumber(node: ExpressionNode): boolean {
    return node.concatTokens().startsWith("+-");
  }
}
