import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {IntegerType, StructureType, TableType, VoidType} from "../types/basic";
import {Source} from "./expressions/source";
import {resultType} from "./_result_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";

/** Checks an operand in a position whose type is known, "#" of a constructor expression takes this type. Returns the type to
 * be compared with the type of the position: for "COND #( ... )" and the like the type of the first result */
export function runOperand(operand: ExpressionNode, type: AbstractType | undefined, input: SyntaxInput): AbstractType | undefined {
  const found = Source.runSyntax(operand, input, type);
  const isOperated = operand.findDirectExpression(Expressions.ArithOperator) !== undefined || operand.findDirectTokenByText("&&") !== undefined;
  const result = isOperated ? undefined : resultType(operand);
  if (type !== undefined && TypeUtils.isNumeric(result) && takesNoNumber(type, input)) {
    const operator = operand.getFirstToken().getStr().toUpperCase();
    const message = `The result of "${operator} #" is a number, it cannot be converted to the type of the operand`;
    input.issues.push(syntaxIssue(input, operand.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  }
  return result ?? found;
}

/** a number cannot be converted to a table, a reference, or a structure that is not character-like */
function takesNoNumber(type: AbstractType, input: SyntaxInput): boolean {
  return type instanceof TableType && type.isWithHeader() === false
    || TypeUtils.isReference(type)
    || (type instanceof StructureType && type.containsVoid() === false && new TypeUtils(input.scope).isFlatCharLike(type) === false);
}

/** An operand in a numeric expression position of type i, "DO n TIMES" or "INDEX idx" */
export function runIntegerOperand(operand: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
  return runOperand(operand, IntegerType.get(), input);
}

/** Checks the sources of a statement or expression, those directly behind one of the keywords are in a position of type i */
export function runSources(node: StatementNode | ExpressionNode, integerBehind: readonly string[], input: SyntaxInput,
                           skip: readonly (ExpressionNode | undefined)[] = []): void {
  let keyword = "";
  for (const child of node.getChildren()) {
    if (child instanceof TokenNode) {
      keyword = child.concatTokens().toUpperCase();
      continue;
    } else if (child.get() instanceof Expressions.Source && skip.includes(child) === false) {
      if (integerBehind.includes(keyword)) {
        runIntegerOperand(child, input);
      } else {
        Source.runSyntax(child, input);
      }
    }
    keyword = "";
  }
}
