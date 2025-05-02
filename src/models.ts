// This is a generated file. Modifications will be overwritten.
import { BaseModel, Dict, integer, Integer, Optional, transformValue } from '@amazon-web-services-cloudformation/cloudformation-cli-typescript-lib';
import { Exclude, Expose, Type, Transform, TransformFnParams } from 'class-transformer';

export class ResourceModel extends BaseModel {
    @Exclude()
    public static readonly TYPE_NAME: string = 'Surnet::ParameterStore::Certificate';

    @Exclude()
    protected readonly IDENTIFIER_KEY_NAME: string = '/properties/Name';

    @Expose({ name: 'PrivateKeyArn' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'privateKeyArn', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    privateKeyArn?: Optional<string>;
    @Expose({ name: 'PublicKeyArn' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'publicKeyArn', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    publicKeyArn?: Optional<string>;
    @Expose({ name: 'Name' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'name', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    name?: Optional<string>;
    @Expose({ name: 'Description' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'description', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    description?: Optional<string>;
    @Expose({ name: 'KeyId' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'keyId', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    keyId?: Optional<string>;
    @Expose({ name: 'Tier' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'tier', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    tier?: Optional<string>;
    @Expose({ name: 'CertificateOptions' })
    @Type(() => CertificateOptions)
    certificateOptions?: Optional<CertificateOptions>;
    @Expose({ name: 'PrivateKey' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'privateKey', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    privateKey?: Optional<string>;
    @Expose({ name: 'PublicKey' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'publicKey', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    publicKey?: Optional<string>;
    @Expose({ name: 'Tags' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(Tag, 'tags', params.value, params.obj, [Set]),
        {
            toClassOnly: true,
        }
    )
    tags?: Optional<Set<Tag>>;

    @Exclude()
    public getPrimaryIdentifier(): Dict {
        const identifier: Dict = {};
        if (this.name != null) {
            identifier[this.IDENTIFIER_KEY_NAME] = this.name;
        }

        // only return the identifier if it can be used, i.e. if all components are present
        return Object.keys(identifier).length === 1 ? identifier : null;
    }

    @Exclude()
    public getAdditionalIdentifiers(): Array<Dict> {
        const identifiers: Array<Dict> = new Array<Dict>();
        // only return the identifiers if any can be used
        return identifiers.length === 0 ? null : identifiers;
    }
}

export class CertificateOptions extends BaseModel {

    @Expose({ name: 'Serial' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(Integer, 'serial', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    serial?: Optional<integer>;

}

export class Tag extends BaseModel {

    @Expose({ name: 'Key' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'key', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    key?: Optional<string>;
    @Expose({ name: 'Value' })
    @Transform(
        (params: TransformFnParams) =>
            transformValue(String, 'value_', params.value, params.obj, []),
        {
            toClassOnly: true,
        }
    )
    value_?: Optional<string>;

}

export class TypeConfigurationModel extends BaseModel {


}

