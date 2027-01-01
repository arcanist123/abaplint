import * as Expressions from "../../2_statements/expressions";
import {ParenLeft} from "../../1_lexer/tokens";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {Dynamic} from "../expressions/dynamic";
import {TypeUtils} from "../_type_utils";
import {FieldChain} from "../expressions/field_chain";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {FieldName} from "../expressions/field_name";
import {BuiltInCall} from "../_builtin_call";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CSequenceType, DataType, SimpleType, StructureType, TableAccessType, TableType, UTCLongType} from "../../types/basic";
import {ignoreSubstringBounds, isFullLength, isNegativeNumber, reportNegativeNumber} from "../expressions/_substring";

export class Write implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

// todo, more

    let second = node.getChildren()[1];
    if (second.get() instanceof Expressions.WriteOffsetLength) {
      second = node.getChildren()[2];
    }

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      const issueCount = input.issues.length;
      const type = Source.runSyntax(s, input);

      // "Arithmetic calculation not permitted here" on a system, while abs( x ) or lines( itab ) is fine
      const call = s === second && issueCount === input.issues.length
        ? BuiltInCall.fromSource(s, input) : undefined;
      if (call !== undefined && BuiltInCall.isNumeric(call) && BuiltInCall.hasDataObjectArgument(call) === false) {
        const message = `Numeric function "${BuiltInCall.callName(call)}" in WRITE takes only a single data object as argument`;
        input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
        return;
      }

      // a utclong is written as a time stamp, although it is not character-like elsewhere
      if (s === second
          && !(type instanceof UTCLongType)
          && new TypeUtils(input.scope).isCharLike(type) === false
          && new TypeUtils(input.scope).isHexLike(type) === false) {
        const message = "Source not character like";
        input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
        return;
      }
    }

    for (const s of node.findDirectExpression(Expressions.WriteOffsetLength)?.findDirectExpressions(Expressions.SimpleFieldChain2) || []) {
      FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
    }

    for (const s of Dynamic.findOutsideTableExpressions(node)) {
      Dynamic.runSyntax(s, input);
    }

    // "COLOR = var"
    for (const s of node.findDirectExpression(Expressions.Color)?.findDirectExpressions(Expressions.SimpleSource3) || []) {
      Source.runSyntax(s, input);
    }

    // "INTENSIFIED = var", "HOTSPOT = var" and the like
    for (const s of node.findDirectExpressions(Expressions.FieldSub)) {
      FieldName.runSyntax(s, input, ReferenceType.DataReadReference);
    }

    const target = node.findDirectExpression(Expressions.Target);
    if (target) {
      const negative = Write.findWrongNegative(target);
      const usualBounds = negative === undefined && Write.hasUsualBounds(target);
      // "WRITE ... TO itab INDEX" needs an internal table
      const withIndex = node.findDirectTokenByText("INDEX") !== undefined;
      const isOrdinary = usualBounds === false && withIndex === false;
      const targetType = Target.runSyntax(target, usualBounds ? input : ignoreSubstringBounds(input, target));
      if (negative) {
        reportNegativeNumber(negative, input);
      } else if (withIndex && usualBounds === false && targetType instanceof TableType && input.scope.isAnyOO() === false) {
        if (Write.hasWritableRows(targetType, input) === false) {
          const message = `"${target.concatTokens()}" must be a standard table without secondary keys and with a character-like row type`;
          input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
        }
      } else if (new TypeUtils(input.scope).isCharLikeField(targetType) === false
          && (isOrdinary === false || Write.isKnownAtRuntime(targetType) === false)) {
        const message = `"${target.concatTokens()}" must be a character-like field (data type C, N, D, or T, got "${
          targetType?.constructor.name}")`;
        input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
      }
    }

  }

  // "WRITE ... TO itab INDEX n" writes into a row of the table, also if it has a header line. It is obsolete and not possible in classes
  private static hasWritableRows(table: TableType, input: SyntaxInput): boolean {
    const access = table.getAccessType();
    if ((access !== undefined && access !== TableAccessType.standard) || (table.getOptions().secondary ?? []).length > 0) {
      return false;
    }
    const row = table.getRowType();
    const utils = new TypeUtils(input.scope);
    return row instanceof StructureType ? utils.isFlatCharLike(row) : utils.isCharLikeField(row);
  }

  // generic types that can have a character-like field behind them, in addition to those of isCharLikeField()
  private static isKnownAtRuntime(type: AbstractType | undefined): boolean {
    return type instanceof DataType
      || type instanceof SimpleType
      || type instanceof CSequenceType;
  }

  // a negative offset or length is only expected to be possible if the bounds are not checked. Behind a component that is found at
  // runtime it has to be dereferenced, "struct-(name)->*+-1(1)"
  private static findWrongNegative(target: ExpressionNode): ExpressionNode | undefined {
    const children = target.getChildren();
    const negative = children.find(isNegativeNumber);
    if (!(negative instanceof ExpressionNode)) {
      return undefined;
    }
    const field = children.filter(c => !(c.get() instanceof Expressions.FieldOffset || c.get() instanceof Expressions.FieldLength));
    const isDynamic = field.some(c => c.get() instanceof ParenLeft)
      && !(field[field.length - 1].get() instanceof Expressions.Dereference);
    return isDynamic || Write.hasUsualBounds(target) ? negative : undefined;
  }

  // the length "*" and an expression as the target are not expected to be possible, so these are checked like everywhere else
  private static hasUsualBounds(target: ExpressionNode): boolean {
    return target.getChildren().some(isFullLength)
      || target.findDirectExpression(Expressions.TableExpression) !== undefined
      || target.findDirectExpression(Expressions.Cast) !== undefined
      || target.findDirectExpression(Expressions.NewObject) !== undefined;
  }
}
