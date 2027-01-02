import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {CharacterType, IntegerType, NumericType, StructureType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CurrentScope} from "../_current_scope";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {DatabaseTableSource} from "./database_table";
import {Dynamic} from "./dynamic";
import {FieldChain} from "./field_chain";
import {Source} from "./source";
import {SQLHostVariables} from "./sql_host_variables";
import {SQLIn} from "./sql_in";
import {SQLSource} from "./sql_source";

export class SQLCompare {

  public static runSyntax(node: ExpressionNode | StatementNode, input: SyntaxInput, tables: DatabaseTableSource[],
                          columnsInCase: ReadonlySet<ExpressionNode>): void {

    let sourceType: AbstractType | undefined;
    let token: AbstractToken | undefined;

    if (node.getFirstChild()?.get() instanceof Expressions.Dynamic) {
      Dynamic.runSyntax(node.getFirstChild() as ExpressionNode, input);
      return;
    }

    for (const s of node.findDirectExpressionsMulti([Expressions.SimpleSource3, Expressions.Source])) {
      Source.runSyntax(s, input);
    }

    // the operands of a calculation in the condition of CASE, "n > - @i" and "n > ( 2 * ( @i + 1 ) )"
    for (const s of node.findDirectExpressions(Expressions.SimpleFieldChain2)) {
      FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
    }
    // also the host variables in the filter of a path, "\_assoc[ f = @c ]-g", and in CASE as an operand
    for (const s of node.findDirectExpressionsMulti([Expressions.SQLParenCalculation, Expressions.SQLPathForColumn, Expressions.SQLCase])) {
      SQLHostVariables.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.SQLSource)) {
      if (columnsInCase.has(s.getFirstChild() as ExpressionNode)) {
        continue;
      }
      for (const child of s.getChildren()) {
        if (child instanceof ExpressionNode) {
          token = child.getFirstToken();
          break;
        }
      }

      sourceType = SQLSource.runSyntax(s, input);
    }

    const sqlin = node.findDirectExpression(Expressions.SQLIn);
    if (sqlin) {
      SQLIn.runSyntax(sqlin, input);
    }

    const fieldName = node.findDirectExpression(Expressions.SQLFieldName)?.concatTokens().toUpperCase();
    if (fieldName && sourceType && token) {
// check compatibility for rule sql_value_conversion
      const targetType = this.findType(fieldName, tables, input.scope);

      let message = "";
      if (sourceType instanceof IntegerType
          && targetType instanceof CharacterType) {
        message = `${fieldName}: Integer to CHAR conversion`;
      } else if (sourceType instanceof IntegerType
          && targetType instanceof NumericType) {
        message = `${fieldName}: Integer to NUMC conversion`;
      } else if (sourceType instanceof NumericType
          && targetType instanceof IntegerType) {
        message = `${fieldName}: NUMC to Integer conversion`;
      } else if (sourceType instanceof CharacterType
          && targetType instanceof IntegerType) {
        message = `${fieldName}: CHAR to Integer conversion`;
      } else if (sourceType instanceof CharacterType
          && targetType instanceof CharacterType
          && sourceType.getLength() > targetType.getLength()) {
        message = `${fieldName}: Source field longer than database field, CHAR -> CHAR`;
      } else if (sourceType instanceof NumericType
          && targetType instanceof NumericType
          && sourceType.getLength() > targetType.getLength()) {
        message = `${fieldName}: Source field longer than database field, NUMC -> NUMC`;
      }
      if (message !== "") {
        input.scope.addSQLConversion(fieldName, message, token);
      }
    }
  }

  private static findType(fieldName: string, tables: DatabaseTableSource[], scope: CurrentScope): AbstractType | undefined {
    for (const t of tables) {
      const type = t?.parseType(scope.getRegistry());
      if (type instanceof StructureType) {
        return type.getComponentByName(fieldName);
      }
    }
    return undefined;
  }

}