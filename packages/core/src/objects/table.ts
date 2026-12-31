import * as Types from "../abap/types/basic";
import {AbstractObject} from "./_abstract_object";
import {xmlToArray} from "../xml_utils";
import {IRegistryLookup} from "../_iregistry";
import {DDIC} from "../ddic";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {AnyType, DataReference, GenericObjectReferenceType} from "../abap/types/basic";
import {IObjectAndToken} from "../_iddic_references";
import {LanguageVersion} from "../version";
import {IAllowedNaming} from "./_iobject";
import type {DataElement} from "./data_element";

export enum EnhancementCategory {
  NotClassified = "0",
  CannotBeEnhanced = "1",
  Character = "2",
  CharacterOrNumeric = "3",
  Deep = "4",
}

export enum TableCategory {
  Transparent = "TRANSP",
  Structure = "INTTAB",
  Cluster = "CLUSTER",
  Pooled = "POOL",
  View = "VIEW",
  Append = "APPEND",
}

export type SecondaryIndex = {
  name: string,
  fields: string[],
};

type TableField = {
  FIELDNAME: string,
  ROLLNAME?: string,
  COMPTYPE?: string,
  PRECFIELD?: string,
  LENG?: string,
  INTLEN?: string,
  INTTYPE?: string,
  DATATYPE?: string,
  DECIMALS?: string,
  KEYFLAG?: string,
  GROUPNAME?: string,
  CHECKTABLE?: string,
  REFTABLE?: string,
  REFFIELD?: string,
  REFTYPE?: string,
  DDTEXT?: string,
};

export class Table extends AbstractObject {
  private parsedData: {
    tableCategory?: TableCategory | undefined,
    clientDependent?: boolean,
    dataClass?: string,
    deliveryClass?: string,
    sizeCategory?: string,
    changeLogging?: boolean,
    enhancementCategory?: EnhancementCategory,
    description?: string,
    secondaryIndexes?: SecondaryIndex[],
    fields: TableField[]} | undefined;
  private parsedType: AbstractType | undefined = undefined;

  public getType(): string {
    return "TABL";
  }

  public getDescription(): string | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.description;
  }

  public getSecondaryIndexes(): SecondaryIndex[] | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.secondaryIndexes;
  }

  public getFields() {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    return this.parsedData?.fields;
  }

  public getAllowedNaming(): IAllowedNaming {
    let length = 30;
    const regex = /^((\/[A-Z_\d]{3,8}\/)|[a-zA-Z0-9]{3}|CI_)\w+$/;

    if (this.getTableCategory() === TableCategory.Transparent) {
      length = 16;
    }

    return {
      maxLength: length,
      allowNamespace: true,
      customRegex: regex,
    };
  }

  public setDirty(): void {
    this.parsedData = undefined;
    this.parsedType = undefined;
    super.setDirty();
  }

  public listKeys(reg: IRegistryLookup): string[] {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    if (this.parsedData === undefined) {
      return [];
    }

    const ret: string[] = [];
    for (const p of this.parsedData.fields) {
      if (p.KEYFLAG === "X" && (p.FIELDNAME === ".INCLUDE" || p.FIELDNAME.startsWith(".INCLU-"))) {
        let lookup = new DDIC(reg).lookupTableOrView(p.PRECFIELD).type;
        if (lookup instanceof TypedIdentifier) {
          lookup = lookup.getType();
        }
        // same naming as in parseType(), "--AP" are .APPENDS and get no suffix
        const postfix = p.FIELDNAME.startsWith(".INCLU-") && p.FIELDNAME !== ".INCLU--AP"
          ? p.FIELDNAME.substring(".INCLU-".length) : "";
        if (lookup instanceof Types.StructureType) {
          for (const c of lookup.getComponents()) {
            if (c.asInclude === true) {
              // a group is another name for fields that are components themselves, it is not a field of the table
              continue;
            }
            ret.push(c.name + postfix);
          }
        }
      } else if (p.KEYFLAG === "X") {
        ret.push(p.FIELDNAME);
      }
    }
    return ret;
  }

  /** returns the name of the client field, if the first key field is a client field */
  public getClientField(reg: IRegistryLookup): string | undefined {
    const first = this.listKeys(reg)[0];
    if (first === undefined) {
      return undefined;
    }
    const {datatype} = this.findFirstDatatype(reg, true);
    if (datatype === undefined) {
      // the type is not known, go by the flag or the name
      return this.parsedData?.clientDependent === true || ["MANDT", "CLIENT"].includes(first.toUpperCase()) ? first : undefined;
    }
    return datatype === "CLNT" ? first : undefined;
  }

  /** like getClientField(), but also returns the first key field if it is not known whether it is a client field */
  public getPossibleClientField(reg: IRegistryLookup): string | undefined {
    const {datatype} = this.findFirstDatatype(reg, true);
    return datatype === undefined || datatype === "CLNT" ? this.listKeys(reg)[0] : undefined;
  }

  /** true if client dependent: CLIDEP set or the first key field has type CLNT, false if the type of the first key
   * field is known and not CLNT, undefined if not known */
  public isClientDependent(reg: IRegistryLookup): boolean | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    if (this.parsedData?.clientDependent === true) {
      return true;
    }
    const {datatype, skipped} = this.findFirstDatatype(reg, true);
    if (datatype === undefined || skipped === true) {
      return undefined;
    }
    return datatype === "CLNT";
  }

  public parseType(reg: IRegistryLookup): AbstractType {
    if (this.parsedData === undefined) {
      this.parseXML();
      if (this.parsedData === undefined) {
        return new Types.UnknownType("Table, parser error");
      }
    }

    let invalid: AbstractType | undefined;
    if (reg.getConfig().getLanguageVersion() === LanguageVersion.Cloud
        && this.parsedData.dataClass === "USER3") {
      invalid = new Types.UnknownType("Data class = USER3 not allowed in cloud");
    } else if (this.getTableCategory() === TableCategory.Transparent) {
      if (this.listKeys(reg).length === 0) {
        invalid = new Types.UnknownType("Table " + this.getName() + " has no key fields");
      } else if (this.keyFieldsNotFirst()) {
        invalid = new Types.UnknownType("Table " + this.getName() + " key fields must be first");
      }
    }

    if (invalid === undefined && this.parsedType) {
      return this.parsedType;
    }

    // the references are set on every path, also for an invalid table, renaming relies on them
    const references: IObjectAndToken[] = [];
    const type = this.buildType(reg, this.parsedData.fields, references);
    reg.getDDICReferences().setUsing(this, references);

    if (invalid !== undefined) {
      return invalid;
    } else if (type instanceof Types.StructureType) {
      this.parsedType = type;
    }
    return type;
  }

  private buildType(reg: IRegistryLookup, fields: TableField[], references: IObjectAndToken[]): AbstractType {
    const components: Types.IStructureComponent[] = [];
    const ddic = new DDIC(reg);
    // an .INCLUDE that cannot be resolved makes the full structure unknown or void,
    // the fields after it are still looked at, to collect their references
    let failed: AbstractType | undefined;
    for (const field of fields) {
      const comptype = field.COMPTYPE ? field.COMPTYPE : "";
      if (comptype === "E") { // data element
        const lookup = ddic.lookupDataElement(field.ROLLNAME);
        components.push({name: field.FIELDNAME, type: lookup.type});
        if (lookup.object) {
          references.push({object: lookup.object});
        }
      } else if (field.FIELDNAME === ".INCLUDE"
          || field.FIELDNAME.startsWith(".INCLU-")) {
        if (field.PRECFIELD === undefined) {
          failed = failed ?? new Types.UnknownType("Table, parser error, PRECFIELD undefined, " + this.getName());
          continue;
        }
        const lookup = ddic.lookupTableOrView(field.PRECFIELD);
        let found = lookup.type;
        if (lookup.object) {
          references.push({object: lookup.object});
        }
        if (found instanceof TypedIdentifier) {
          found = found.getType();
        }
        if (found instanceof Types.StructureType) {
          // Note: "--AP" are .APPENDS and get no suffix
          const append = field.FIELDNAME === ".INCLU--AP";
          // the components of an .INCLUDE or append are aligned like a substructure, one object per
          // .INCLUDE keeps two includes of the same structure apart
          const include: Types.IStructureInclude = append
            ? {name: field.PRECFIELD, type: found, append: true}
            : {name: field.PRECFIELD, type: found};
          const postfix = append === false && field.FIELDNAME.startsWith(".INCLU-")
            ? field.FIELDNAME.substring(".INCLU-".length) : "";
          if (field.GROUPNAME !== undefined) {
            // the type has the names without the suffix, as for INCLUDE TYPE ... RENAMING WITH SUFFIX
            const group: Types.IStructureComponent = {name: field.GROUPNAME, type: found, asInclude: true, includes: [include]};
            components.push(postfix === "" ? group : {...group, suffix: postfix});
          }

          // copy all of the component, a group of the included structure stays a group, and its suffixes add up
          for (const c of found.getComponents()) {
            const copy: Types.IStructureComponent = {...c, name: c.name + postfix, includes: [include, ...c.includes ?? []]};
            components.push(c.asInclude === true && postfix !== "" ? {...copy, suffix: (c.suffix ?? "") + postfix} : copy);
          }
        } else if ((field.PRECFIELD?.startsWith("CI_") || field.PRECFIELD?.startsWith("SI_"))
            && found instanceof Types.UnknownType) {
          continue;
        } else if (found instanceof Types.UnknownType || found instanceof Types.VoidType) {
          // void sets the full structure to void
          failed = failed ?? found;
          continue;
        } else {
          components.push({name: field.FIELDNAME, type: found});
        }
      } else if (comptype === "S") {
        const lookup = ddic.lookupTableOrView(field.ROLLNAME);
        components.push({name: field.FIELDNAME, type: lookup.type});
        if (lookup.object) {
          references.push({object: lookup.object});
        }
      } else if (comptype === "R") {
        if (field.ROLLNAME === undefined) {
          components.push({
            name: field.FIELDNAME,
            type: new Types.UnknownType("Table " + this.getName() + ", ROLLNAME undefined, " + field.FIELDNAME)});
        } else if (field.ROLLNAME === "DATA") {
          components.push({
            name: field.FIELDNAME,
            type: new DataReference(AnyType.get())});
        } else if (field.ROLLNAME === "OBJECT") {
          components.push({
            name: field.FIELDNAME,
            type: new GenericObjectReferenceType()});
        } else if (field.REFTYPE === "S") {
          const lookup = ddic.lookupTableOrView(field.ROLLNAME);
          components.push({name: field.FIELDNAME, type: new DataReference(lookup.type)});
          if (lookup.object) {
            references.push({object: lookup.object});
          }
        } else if (field.REFTYPE === "L") {
          const lookup = ddic.lookupTableType(field.ROLLNAME);
          components.push({name: field.FIELDNAME, type: new DataReference(lookup.type)});
          if (lookup.object) {
            references.push({object: lookup.object});
          }
        } else if (field.REFTYPE === "E") {
          const lookup = ddic.lookupDataElement(field.ROLLNAME);
          components.push({name: field.FIELDNAME, type: new DataReference(lookup.type)});
          if (lookup.object) {
            references.push({object: lookup.object});
          }
        } else {
          const lookup = ddic.lookupObject(field.ROLLNAME);
          components.push({name: field.FIELDNAME, type: lookup.type});
          if (lookup.object) {
            references.push({object: lookup.object});
          }
        }
      } else if (comptype === "L") {
        const lookup = ddic.lookupTableType(field.ROLLNAME);
        components.push({name: field.FIELDNAME, type: lookup.type});
        if (lookup.object) {
          references.push({object: lookup.object});
        }
      } else if (comptype === "") { // built in
        if (field.ROLLNAME) {
          // typed with a data element, but its built-in type is given directly, still a reference
          const dtel = reg.getObject("DTEL", field.ROLLNAME);
          if (dtel) {
            references.push({object: dtel});
          }
        }
        const datatype = field.DATATYPE;
        const length = field.LENG ? field.LENG : field.INTLEN;
        components.push({
          name: field.FIELDNAME,
          type: datatype === undefined
            ? new Types.UnknownType("Table " + this.getName() + ", DATATYPE undefined, " + field.FIELDNAME)
            : ddic.textToType({
              text: datatype,
              length: length,
              decimals: field.DECIMALS,
              infoText: this.getName() + "-" + field.FIELDNAME,
              description: field.DDTEXT,
            })});
      } else {
        components.push({
          name: field.FIELDNAME,
          type: new Types.UnknownType("Table " + this.getName() + ", unknown component type \"" + comptype + "\"")});
      }

      if (field.CHECKTABLE) {
        const lookup = ddic.lookupTableOrView2(field.CHECKTABLE);
        if (lookup) {
          references.push({object: lookup});
        }
      }
    }

    if (failed !== undefined) {
      return failed;
    } else if (components.length === 0) {
      return new Types.UnknownType("Table/Structure " + this.getName() + " does not contain any components");
    }

    return new Types.StructureType(components, this.getName(), this.getName(), this.getDescription());
  }

  public getTableCategory(): TableCategory | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.tableCategory;
  }

  public getDeliveryClass(): string | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.deliveryClass;
  }

  public getSizeCategory(): string | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.sizeCategory;
  }

  /** "log data changes" in technical settings, DD09L-PROTOKOLL */
  public isChangeLoggingEnabled(): boolean {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    return this.parsedData?.changeLogging ?? false;
  }

  public getEnhancementCategory(): EnhancementCategory {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    if (this.parsedData?.enhancementCategory === undefined) {
      return EnhancementCategory.NotClassified;
    }
    return this.parsedData.enhancementCategory;
  }

///////////////

  /** the dictionary type of the first field, or of the first key field, also if it is in an included structure.
   * "datatype" is undefined if not known, "skipped" is set if there is an include before the field that cannot be resolved */
  private findFirstDatatype(reg: IRegistryLookup, onlyKeys: boolean): {datatype: string | undefined, skipped: boolean} {
    let skipped = false;
    for (const field of this.getFields() || []) {
      if (onlyKeys === true && field.KEYFLAG !== "X") {
        continue;
      } else if (field.FIELDNAME !== ".INCLUDE" && field.FIELDNAME.startsWith(".INCLU-") === false) {
        return {datatype: this.findDatatype(reg, field), skipped};
      }

      const lookup = new DDIC(reg).lookupTableOrView(field.PRECFIELD);
      const type = lookup.type instanceof TypedIdentifier ? lookup.type.getType() : lookup.type;
      if (!(type instanceof Types.StructureType)) {
        skipped = true;
        continue;
      } else if (!(lookup.object instanceof Table)) {
        return {datatype: undefined, skipped};
      }
      const included = lookup.object.findFirstDatatype(reg, false);
      return {datatype: included.datatype, skipped: skipped || included.skipped};
    }
    return {datatype: undefined, skipped};
  }

  private findDatatype(reg: IRegistryLookup, field: TableField): string | undefined {
    if (field.DATATYPE !== undefined && field.DATATYPE !== "") {
      return field.DATATYPE;
    } else if (field.ROLLNAME === undefined || (field.COMPTYPE !== undefined && field.COMPTYPE !== "E")) {
      return undefined;
    }
    const dtel = reg.getObject("DTEL", field.ROLLNAME) as DataElement | undefined;
    // an empty tag in the XML gives an empty string
    const datatype = dtel?.getDataType(reg) || undefined;
    return datatype === undefined && field.ROLLNAME.toUpperCase() === "MANDT" ? "CLNT" : datatype;
  }

  private keyFieldsNotFirst(): boolean {
    let seenNonKey = false;
    for (const field of this.parsedData?.fields || []) {
      if (field.KEYFLAG === "X") {
        if (seenNonKey === true) {
          return true;
        }
      } else {
        seenNonKey = true;
      }
    }
    return false;
  }

  private parseXML() {
    const parsed = super.parseRaw2();
    if (parsed === undefined) {
      return;
    }

    this.parsedData = {fields: []};

    if (parsed.abapGit === undefined) {
      return;
    }

// enhancement category
    if (parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.EXCLASS === undefined) {
      this.parsedData.enhancementCategory = EnhancementCategory.NotClassified;
    } else {
      this.parsedData.enhancementCategory = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.EXCLASS;
    }

// table category
    this.parsedData.tableCategory = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.TABCLASS;
    this.parsedData.description = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.DDTEXT;
    this.parsedData.clientDependent = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.CLIDEP === "X";
    this.parsedData.dataClass = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD09L?.TABART;
    this.parsedData.deliveryClass = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD02V?.CONTFLAG;
    this.parsedData.sizeCategory = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD09L?.TABKAT;
    this.parsedData.changeLogging = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD09L?.PROTOKOLL === "X";

// fields
    const fields = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD03P_TABLE;
    for (const field of xmlToArray(fields?.DD03P)) {
      if (typeof field?.FIELDNAME !== "string") {
        continue;
      }
      this.parsedData.fields.push({
        FIELDNAME: field.FIELDNAME,
        ROLLNAME: field.ROLLNAME,
        COMPTYPE: field.COMPTYPE,
        PRECFIELD: field.PRECFIELD,
        LENG: field.LENG,
        INTLEN: field.INTLEN,
        INTTYPE: field.INTTYPE,
        DATATYPE: field.DATATYPE,
        DECIMALS: field.DECIMALS,
        KEYFLAG: field.KEYFLAG,
        GROUPNAME: field.GROUPNAME,
        CHECKTABLE: field.CHECKTABLE,
        REFTABLE: field.REFTABLE,
        REFFIELD: field.REFFIELD,
        REFTYPE: field.REFTYPE,
        DDTEXT: field.DDTEXT,
      });
    }

// secondary indexes
    const indexes = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD12V;;
    this.parsedData.secondaryIndexes = [];
    for (const index of xmlToArray(indexes?.DD12V)) {
      const indexName = index.INDEXNAME;
      const indexFields: string[] = [];
      const indexFieldsXml = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD17V;
      for (const indexField of xmlToArray(indexFieldsXml?.DD17V)) {
        if (indexField.INDEXNAME === indexName) {
          // assumption: fields are listed by POSITION in the xml
          indexFields.push(indexField.FIELDNAME);
        }
      }
      this.parsedData.secondaryIndexes.push({
        name: indexName,
        fields: indexFields,
      });
    }
  }

}
