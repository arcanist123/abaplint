import * as Expressions from "../2_statements/expressions";
import {removeEscape} from "../4_file_information/_identifier";
import {ExpressionNode} from "../nodes";
import {StructureType, TableType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IdentifierMeta} from "../types/_typed_identifier";
import {fragmentViewCovers} from "./_fragment_view";
import {SyntaxInput} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";

/** ASSIGN to a field symbol typed with "FIELD-SYMBOLS <fs> STRUCTURE s DEFAULT dobj": the start of another structure, or a
 * character-like field for a character-like structure, is cast to the structure. This is not done for a table expression */
export function isCastToStructure(target: ExpressionNode, source: ExpressionNode | undefined, sourceType: AbstractType,
                                  input: SyntaxInput): boolean {
  const fieldSymbol = input.scope.findVariable(removeEscape(target.concatTokens()));
  const structure = fieldSymbol?.getType();
  if (fieldSymbol?.getMeta().includes(IdentifierMeta.FieldSymbolStructure) !== true
      || !(structure instanceof StructureType)
      || source?.findDirectExpression(Expressions.FieldChain)?.getLastChild()?.get() instanceof Expressions.TableExpression) {
    return false;
  }
  const type = sourceType instanceof TableType && sourceType.isWithHeader() ? sourceType.getRowType() : sourceType;
  if (type instanceof StructureType) {
    return fragmentViewCovers(type, structure) !== false;
  }
  const utils = new TypeUtils(input.scope);
  return utils.isFlatCharLike(type) && utils.isFlatCharLike(structure);
}
