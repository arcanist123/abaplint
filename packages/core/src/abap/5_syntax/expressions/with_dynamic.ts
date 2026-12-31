import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {DataReference, FloatType, IntegerType, ObjectReferenceType, PackedType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {Dynamic} from "./dynamic";
import {InlineData} from "./inline_data";
import {SQLHostVariables} from "./sql_host_variables";
import {SQLSource} from "./sql_source";
import {Target} from "./target";

export class WithDynamic {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): void {
    const query = node.findDirectExpression(Expressions.Dynamic);
    if (query && this.cannotHoldQuery(Dynamic.runSyntax(query, input))) {
      const message = `"${query.concatTokens()}" cannot hold a query, a character-like field or a standard table of these is expected`;
      input.issues.push(syntaxIssue(input, query.getFirstToken(), message));
    }

    for (const into of node.findDirectExpressionsMulti([Expressions.SQLIntoTable, Expressions.SQLIntoStructure, Expressions.SQLIntoList])) {
      for (const target of into.findAllExpressions(Expressions.Target)) {
        const inline = target.findDirectExpression(Expressions.InlineData);
        if (inline) {
          const message = `WITH, the query is dynamic, inline declaration not possible`;
          input.issues.push(syntaxIssue(input, inline.getFirstToken(), message));
          // declared anyhow, to avoid findings where the variable is used
          InlineData.runSyntax(inline, input, VoidType.get(CheckSyntaxKey));
        } else {
          Target.runSyntax(target, input);
        }
      }
    }

    for (const addition of node.findDirectExpressionsMulti([Expressions.SQLPackageSize, Expressions.SQLUpTo, Expressions.SQLOffset])) {
      SQLSource.runSyntax(addition, input);
    }

    for (const other of node.findDirectExpressionsMulti([
      Expressions.SQLExtendedResult, Expressions.SQLCreating, Expressions.SQLOptions])) {
      SQLHostVariables.runSyntax(other, input);
    }
  }

  /** only the types that are clearly wrong */
  private static cannotHoldQuery(type: AbstractType | undefined): boolean {
    return type instanceof IntegerType
      || type instanceof PackedType
      || type instanceof FloatType
      || type instanceof DataReference
      || type instanceof ObjectReferenceType;
  }
}
