import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {BuiltIn} from "./_builtin";
import {BuiltInCall} from "./_builtin_call";
import {SyntaxInput} from "./_syntax_input";

/** true if the source is the result of a functional method or a part of it, "get( )", "get( )-comp", "get( )->attr", "ref->get( )".
 * False for a chain that starts with NEW or CAST, for an expression like "get( ) + 1", and for a source in parentheses */
export function isMethodResult(source: ExpressionNode): boolean {
  const call = source.getFirstChild();
  return call instanceof ExpressionNode
    && call.get() instanceof Expressions.MethodCallChain
    && call.findDirectExpression(Expressions.NewObject) === undefined
    && call.findDirectExpression(Expressions.Cast) === undefined
    // the operand behind an operator
    && source.findDirectExpression(Expressions.Source) === undefined;
}

/** true if the source of MOVE is a method result: whether it can be converted to the target is left to the runtime. The same for the
 * numeric functions with one argument, "strlen( txt )" or "abs( i )", while other built-in functions are not possible behind MOVE */
export function isMethodResultOfMove(source: ExpressionNode, input: SyntaxInput): boolean {
  if (isMethodResult(source) === false) {
    return false;
  }
  const builtin = BuiltInCall.fromChain(source.findDirectExpression(Expressions.MethodCallChain), input);
  return builtin === undefined || BuiltIn.hasUnnamedArgument(BuiltInCall.callName(builtin));
}
