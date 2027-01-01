import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {RaiseMessage} from "../_raise_message";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {Let} from "./let";
import {Throw} from "./throw";
import {resultLets, runResult} from "../_result_let";
import {inferGenericResult, setOperandWithoutType} from "../_generic_conv";
import {isConstant} from "../_constant_operand";
import {ObjectOriented} from "../_object_oriented";
import {TokenNode} from "../../nodes";

export class SwitchBody {
  /** @param generic passed to a parameter of the generic type targetType, which has rules of its own for # */
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType,
    generic = false): AbstractType | undefined {
    if (node === undefined) {
      return;
    }

    RaiseMessage.checkThrows(node, input);

    // the LET bindings in front of the body are visible in the operand and in the results
    const first = node.getFirstChild();
    const leading = first instanceof ExpressionNode && first.get() instanceof Expressions.Let ? first : undefined;
    const scoped = Let.runSyntax(leading, input);

    // the LET bindings in front of a result are visible only in that result
    const lets = resultLets(node);

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
    }

    // the first result with a value, a THROW in front of it does not give a type
    const results = this.findResults(node);
    const then = results.find(r => r.get() instanceof Expressions.Source);
    let type: AbstractType | undefined = undefined;
    if (then !== undefined) {
      type = runResult(then, lets, input, () => generic === true && targetType !== undefined
        ? inferGenericResult(then === results[0] ? then : undefined, targetType, input, target => Source.runSyntax(then, input, target))
        : Source.runSyntax(then, input, targetType));
    }
    const laterType = generic === true ? type ?? targetType : targetType ?? type;

    const operand = node.findDirectExpression(Expressions.Source);
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (s === then) {
        continue;
      } else if (s === operand) {
        // the operand gives # no type, "SWITCH #( COND #( ... ) WHEN 5 THEN 1 )"
        setOperandWithoutType(s);
        Source.runSyntax(s, input);
        continue;
      }
      runResult(s, lets, input, () => Source.runSyntax(s, input, laterType));
    }

    // the operands after WHEN and OR are constant, a literal or a constant
    let previous: string | undefined;
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        previous = child.concatTokens().toUpperCase();
        continue;
      }
      if ((previous === "WHEN" || previous === "OR")
          && child.get() instanceof Expressions.Source
          && SwitchBody.isConstantOperand(child, input) === false) {
        const message = "The operand after WHEN must be a literal or a constant, \"" + child.concatTokens() + "\"";
        input.issues.push(syntaxIssue(input, child.getFirstToken(), message));
      }
      previous = undefined;
    }

    // the helper fields in front of a THROW are visible in its parameters
    for (const t of node.findDirectExpressions(Expressions.Throw)) {
      runResult(t, lets, input, () => Throw.runSyntax(t, input));
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return type;
  }

  /** the results behind THEN and ELSE, a source or a THROW, without the LET expressions in front of them */
  private static findResults(node: ExpressionNode): ExpressionNode[] {
    const ret: ExpressionNode[] = [];
    let expected = false;
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        expected = ["THEN", "ELSE"].includes(child.concatTokens().toUpperCase());
      } else if (expected === true && !(child.get() instanceof Expressions.Let)) {
        ret.push(child);
        expected = false;
      }
    }
    return ret;
  }

  /** A literal, also literals joined with "&", or a constant, also a component of a structured one.
   * Something that is not known is not reported */
  private static isConstantOperand(source: ExpressionNode, input: SyntaxInput): boolean {
    const children = source.getChildren();
    if (children.length !== 1) {
      return false;
    }
    const child = children[0];
    if (child.get() instanceof Expressions.Constant) {
      return true;
    } else if (!(child instanceof ExpressionNode) || !(child.get() instanceof Expressions.FieldChain)) {
      return false;
    }

    const chain = child.getChildren();
    const first = chain[0];
    if (chain.some(c => c.concatTokens() === "->")) {
      // a constant can also be reached through a reference, "ref->constant", not resolved here
      return true;
    }
    const plain = chain.slice(1).every(c => c.get() instanceof Expressions.ComponentName
      || c.get() instanceof Expressions.AttributeName
      || ["-", "=>"].includes(c.concatTokens()));
    if (plain === false) {
      // a field symbol, a dereference, an offset or length, a table expression
      return false;
    }

    if (first.get() instanceof Expressions.ClassName) {
      // constants are not listed among the attributes
      const def = input.scope.findObjectDefinition(first.concatTokens());
      return new ObjectOriented(input.scope).searchAttributeName(def, chain[2]?.concatTokens()) === undefined;
    } else if (first.get() instanceof Expressions.SourceField) {
      const found = input.scope.findVariable(first.concatTokens());
      return found === undefined || isConstant(found, {builtIn: true});
    }
    return false;
  }
}
