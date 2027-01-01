import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {For} from "./for";
import {Source} from "./source";
import {booleanFunction} from "../_boolean_function";
import {inferGenericDeclaration, inferGenericResult} from "../_generic_conv";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFieldDefinition} from "./inline_field_definition";
import {VoidType} from "../../types/basic";
import {UnknownType} from "../../types/basic/unknown_type";
import {ReduceNext} from "./reduce_next";
import {Let} from "./let";
import {ScopeType} from "../_scope_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";

export class ReduceBody {
  /** @param generic passed to a parameter of the generic type targetType, which has rules of its own for # */
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined,
    generic = false): AbstractType | undefined {

    if (node === undefined) {
      return;
    }

    let scoped = false;
    const letNode = node.findDirectExpression(Expressions.Let);
    if (letNode) {
      scoped = Let.runSyntax(letNode, input);
    }

    let first: AbstractType | undefined = undefined;
    // the type of #, where it is not the type of the first variable
    let inferred: AbstractType | undefined = undefined;
    for (const i of node.findDirectExpressions(Expressions.InlineFieldDefinition)) {
      if (scoped === false) {
        input.scope.push(ScopeType.Let, "LET", node.getFirstToken().getStart(), input.filename);
        scoped = true;
      }

      if (first !== undefined) {
        // only the first declaration determines the result, # of the others does not take the type of the REDUCE
        InlineFieldDefinition.runSyntax(i, input, s => this.runHelper(s, input));
        continue;
      }

      const found = InlineFieldDefinition.runSyntax(i, input, s => {
        if (generic === false || targetType === undefined) {
          return Source.runSyntax(s, input, targetType);
        }
        let type: AbstractType | undefined = undefined;
        inferred = inferGenericResult(s, targetType, input, target => {
          type = Source.runSyntax(s, input, target);
          return type;
        });
        return type;
      });
      if (found) {
        first = found;
        const source = i.findDirectExpression(Expressions.Source);
        if (generic === true && targetType !== undefined && (source === undefined || booleanFunction(source) !== undefined)) {
          // declared with TYPE, or with the type of xsdbool( ), c LENGTH 1
          inferred = inferGenericDeclaration(found, targetType, input);
        }
      }
    }

    let forScopes = 0;
    for (const forNode of node.findDirectExpressions(Expressions.For) || []) {
      const scoped = For.runSyntax(forNode, input);
      if (scoped === true) {
        forScopes++;
      }
    }

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.ReduceNext)) {
      ReduceNext.runSyntax(s, input);
    }

    this.checkInitAssigned(node, input);

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    for (let i = 0; i < forScopes; i++) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    if (first) {
      return inferred ?? first;
    } else {
      return new UnknownType("todo, ReduceBody");
    }
  }

  // the value of a further variable, it must give the type on its own, "y = VALUE #( )" does not
  private static runHelper(source: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
    const type = Source.runSyntax(source, input);
    if (type === undefined && source.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#") {
      const message = `No type can be derived for "${source.getFirstToken().getStr().toUpperCase()} #"`;
      input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    return type;
  }

  // every variable and field symbol declared behind INIT must be assigned behind NEXT
  private static checkInitAssigned(node: ExpressionNode, input: SyntaxInput): void {
    const assigned = new Set<string>();
    for (const next of node.findDirectExpressions(Expressions.ReduceNext)) {
      for (const target of next.findDirectExpressions(Expressions.SimpleTarget)) {
        assigned.add(target.getFirstToken().getStr().toUpperCase());
      }
    }

    for (const init of node.findDirectExpressions(Expressions.ReduceInitDefinition)) {
      const name = init.getFirstToken();
      if (assigned.has(name.getStr().toUpperCase()) === false) {
        input.issues.push(syntaxIssue(input, name, "INIT variable " + name.getStr() + " must be assigned behind NEXT"));
        return;
      }
    }
  }
}
