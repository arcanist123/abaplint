import {IStatement} from "./_statement";
import {seq, alt, opt, plus, stopBefore, ver, AlsoIn, verNotLang} from "../combi";
import {Target, Source, Dynamic, Field, TypeName, SimpleSource3, SubstructureComponent} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release, LanguageVersion} from "../../../version";

// todo, similar to DATA or TYPES?
export class CreateData implements IStatement {

  public getMatcher(): IStatementRunnable {

    const areaHandle = seq("AREA HANDLE", Source);
    const typeHandle = seq("TYPE HANDLE", SimpleSource3);

    const type = seq(alt("TYPE",
                         "TYPE REF TO",
                         "TYPE LINE OF"),
                     alt(TypeName, Dynamic));

    const typeTable = seq(alt("TYPE TABLE OF",
                              "TYPE SORTED TABLE OF",
                              "TYPE HASHED TABLE OF",
                              "TYPE STANDARD TABLE OF"),
                          opt("REF TO"),
                          alt(TypeName, Dynamic));

    const like = seq(alt("LIKE",
                         "LIKE LINE OF"),
                     alt(Source, Dynamic));

    const likeTable = seq(alt("LIKE HASHED TABLE OF",
                              "LIKE STANDARD TABLE OF",
                              "LIKE SORTED TABLE OF",
                              "LIKE TABLE OF"),
                          alt(Source, Dynamic));

    const length = seq("LENGTH", Source);
    const initial = seq("INITIAL SIZE", Source);
    const decimals = seq("DECIMALS", Source);
    const uniq = alt("UNIQUE", "NON-UNIQUE");
    const emptyKey = ver(Release.v740sp02, "EMPTY KEY", {also: AlsoIn.OpenABAP});
    const def = seq(opt(uniq), alt("DEFAULT KEY", emptyKey));

    // "INITIAL SIZE" starts the addition, also where the row has components with these names
    const components = plus(alt(seq(stopBefore("INITIAL", "SIZE"), Field), SubstructureComponent));
    const kdef = seq(opt(uniq), "KEY", alt(components, Dynamic));

    const key = seq("WITH", alt(def, kdef));

    const additions = seq(opt(key), opt(initial), opt(length), opt(decimals));

    // for a table, INITIAL SIZE can also be in front of the key
    const specified = alt(seq(alt(type, like), additions),
                          seq(alt(typeTable, likeTable), alt(seq(initial, key), additions)));

    const ret = seq("CREATE DATA",
                    Target,
                    opt(alt(typeHandle, seq(opt(areaHandle), specified))));

    return verNotLang(LanguageVersion.KeyUser, ret);
  }

}
