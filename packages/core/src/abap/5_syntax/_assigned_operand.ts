import * as Expressions from "../2_statements/expressions";
import {Dash, InstanceArrow, ParenLeft} from "../1_lexer/tokens";
import {ExpressionNode} from "../nodes";
import {AnyType, DataType, UnknownType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {withoutParentheses} from "./_parenthesized_operand";

// the operand of IS [NOT] ASSIGNED when it is a source, a field symbol without parentheses around it has its own node.
// Possible are a field symbol, a component or attribute given by a name in parentheses, "struct-(name)", and a generic
// data object behind a dereference, "dref->*". All of them behave like a field symbol. The type is that of the source
export function isAssignedOperand(source: ExpressionNode, type: AbstractType | undefined): boolean {
  const operand = withoutParentheses(source);
  const chain = operand.findDirectExpression(Expressions.FieldChain);
  // a dereference at the end, "dref->*", is a child of the source
  const [first, ...behind] = operand.getChildren();
  if (chain === undefined || first !== chain || behind.some(c => !(c.get() instanceof Expressions.Dereference))) {
    return false;
  }

  const children = [...chain.getChildren(), ...behind];
  const isDereference = (i: number) => children[i]?.get() instanceof Expressions.Dereference;
  const isArrow = (i: number) => children[i]?.get() instanceof InstanceArrow;
  const last = children.length - 1;
  if (last === 0) {
    return children[0].get() instanceof Expressions.SourceFieldSymbol;
  } else if (chain.findDirectExpression(Expressions.TableExpression) !== undefined) {
    return false;
  }

  const name = children.findIndex(c => c.get() instanceof ParenLeft);
  if (name < 0) {
    return isDereference(last)
      && isDereference(last - 1) === false
      && (type === undefined
        || type instanceof AnyType
        || type instanceof DataType
        || type instanceof VoidType
        || type instanceof UnknownType);
  }

  // no name in parentheses is possible in "ref->*-(name)" and "ref->*-comp-(name)"
  let dereferenced = false;
  for (let i = 0; i < name; i++) {
    dereferenced = isDereference(i) || (dereferenced && isArrow(i) === false);
  }
  if (dereferenced) {
    return false;
  }

  // behind the first name only further names and a dereference at the end, each name has three nodes: "(", name, ")"
  let next = name + 3;
  while ((isArrow(next) || children[next]?.get() instanceof Dash) && children[next + 1]?.get() instanceof ParenLeft) {
    next += 4;
  }
  return next > last || (next === last && isDereference(last));
}
