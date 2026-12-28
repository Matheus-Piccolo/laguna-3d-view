# Gera src/esquemas.json: atributos de cada entidade IFC, para converter unidades e IFC2X3 -> IFC4
import json, ifcopenshell.ifcopenshell_wrapper as W
K={'IfcLengthMeasure':'L','IfcAreaMeasure':'A','IfcVolumeMeasure':'V','IfcPlaneAngleMeasure':'P'}
out={}
for key,name in(('IFC2X3','IFC2X3'),('IFC4','IFC4'),('IFC4X3','IFC4X3_ADD2')):
    s=W.schema_by_name(name); ents={}; enums={}
    def kind(t):
        while True:
            if hasattr(t,"as_aggregation_type") and t.as_aggregation_type(): t=t.as_aggregation_type().type_of_element(); continue
            if hasattr(t,"as_named_type") and t.as_named_type(): t=t.as_named_type().declared_type(); continue
            if hasattr(t,"as_enumeration_type") and t.as_enumeration_type():
                e=t.as_enumeration_type(); enums[e.name()]=list(e.enumeration_items()); return 'E'+e.name()
            if hasattr(t,"as_type_declaration") and t.as_type_declaration():
                if t.name() in K: return K[t.name()]
                t=t.as_type_declaration().declared_type(); continue
            return ''
    for d in s.declarations():
        e=d.as_entity()
        if not e or e.is_abstract(): continue
        ents[e.name().upper()]=[a.name()+('?' if a.optional() else '')+(':'+k if (k:=kind(a.type_of_attribute())) else '') for a in e.all_attributes()]
    out[key]={'e':ents,'n':enums}
json.dump(out,open('src/esquemas.json','w'),separators=(',',':'))
print({k:len(v['e']) for k,v in out.items()}, out['IFC4']['e']['IFCCARTESIANPOINTLIST3D'], out['IFC4']['e']['IFCREVOLVEDAREASOLID'], out['IFC2X3']['e']['IFCSPACE'])
