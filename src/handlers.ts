import {
    Action,
    BaseResource,
    exceptions,
    handlerEvent,
    HandlerErrorCode,
    LoggerProxy,
    OperationStatus,
    Optional,
    ProgressEvent,
    ResourceHandlerRequest,
    SessionProxy,
} from '@amazon-web-services-cloudformation/cloudformation-cli-typescript-lib';
import { ResourceModel, Tag, TypeConfigurationModel } from './models';
import { SSM } from 'aws-sdk';
import { generateKeyPairSync } from 'node:crypto';

interface CallbackContext extends Record<string, any> {}

interface CertificateOptions {}
interface Certificate {
    privateKey: string;
    publicKey: string;
}

// Helper function to generate a certificate
function generateCertificates(options: CertificateOptions = {}): Certificate {  
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
            type: 'spki',
            format: 'pem'
        },
        privateKeyEncoding: {
            type: 'pkcs8',
            format: 'pem'
        }
    });
    return {
        privateKey,
        publicKey
    };
}

class Resource extends BaseResource<ResourceModel> {

    /**
     * CloudFormation invokes this handler when the resource is initially created
     * during stack create operations.
     *
     * @param session Current AWS session passed through from caller
     * @param request The request object for the provisioning request passed to the implementor
     * @param callbackContext Custom context object to allow the passing through of additional
     * state or metadata between subsequent retries
     * @param typeConfiguration Configuration data for this resource type, in the given account
     * and region
     * @param logger Logger to proxy requests to default publishers
     */
    @handlerEvent(Action.Create)
    public async create(
        session: Optional<SessionProxy>,
        request: ResourceHandlerRequest<ResourceModel>,
        callbackContext: CallbackContext,
        logger: LoggerProxy,
        typeConfiguration: TypeConfigurationModel,
    ): Promise<ProgressEvent<ResourceModel, CallbackContext>> {
        const model = new ResourceModel(request.desiredResourceState);
        const progress = ProgressEvent.progress<ProgressEvent<ResourceModel, CallbackContext>>(model);
        
        try {
            if (!(session instanceof SessionProxy)) {
                throw new exceptions.InternalFailure('Session not initialized');
            }
            
            logger.log(`Creating parameter ${model.name}`);
            const ssm = session.client<SSM>('SSM');

            let certificate: Certificate;
            if (model.certificateOptions) {
                // Otherwise, generate a certificate
                const certificateOptions: CertificateOptions = model.certificateOptions;
                certificate = generateCertificates({});
            } else {
                throw new exceptions.InvalidRequest('Must specify CertificateOptions');
            }
            
            // Create the PrivateKey parameter
            const privateKeyParams: SSM.Types.PutParameterRequest = {
                Name: `${model.name}/PrivateKey`,
                Type: 'SecureString',
                Value: certificate.privateKey,
                Overwrite: false
            };
            
            if (model.description) privateKeyParams.Description = model.description;
            if (model.keyId) privateKeyParams.KeyId = model.keyId;
            if (model.tier) privateKeyParams.Tier = model.tier;
            if (request.desiredResourceState.tags) privateKeyParams.Tags = Array.from(request.desiredResourceState.tags) as any as SSM.TagList;
            if (request.systemTags) {
                if (!privateKeyParams.Tags) privateKeyParams.Tags = [];
                Object.entries(request.systemTags).forEach(([key, value]) => {
                    privateKeyParams.Tags.push({ Key: key, Value: value });
                });
            }
            
            await ssm.putParameter(privateKeyParams).promise();

            // Create the PublicKey parameter
            const publicKeyParams: SSM.Types.PutParameterRequest = {
                Name: `${model.name}/PublicKey`,
                Type: 'String',
                Value: certificate.publicKey,
                Overwrite: false
            };
            
            if (model.description) publicKeyParams.Description = model.description;
            if (model.keyId) publicKeyParams.KeyId = model.keyId;
            if (model.tier) publicKeyParams.Tier = model.tier;
            if (request.desiredResourceState.tags) publicKeyParams.Tags = Array.from(request.desiredResourceState.tags) as any as SSM.TagList;
            if (request.systemTags) {
                if (!publicKeyParams.Tags) publicKeyParams.Tags = [];
                Object.entries(request.systemTags).forEach(([key, value]) => {
                    publicKeyParams.Tags.push({ Key: key, Value: value });
                });
            }
            
            await ssm.putParameter(publicKeyParams).promise();
            
            // Set the generated value on the model
            model.privateKey = certificate.privateKey;
            model.publicKey = certificate.publicKey;
            progress.resourceModel = model;
            progress.status = OperationStatus.Success;
        } catch (err) {
            logger.log(err);
            throw new exceptions.InternalFailure(err.message);
        }
        return progress;
    }

    /**
     * CloudFormation invokes this handler when the resource is updated
     * as part of a stack update operation.
     *
     * @param session Current AWS session passed through from caller
     * @param request The request object for the provisioning request passed to the implementor
     * @param callbackContext Custom context object to allow the passing through of additional
     * state or metadata between subsequent retries
     * @param typeConfiguration Configuration data for this resource type, in the given account
     * and region
     * @param logger Logger to proxy requests to default publishers
     */
    @handlerEvent(Action.Update)
    public async update(
        session: Optional<SessionProxy>,
        request: ResourceHandlerRequest<ResourceModel>,
        callbackContext: CallbackContext,
        logger: LoggerProxy,
        typeConfiguration: TypeConfigurationModel,
    ): Promise<ProgressEvent<ResourceModel, CallbackContext>> {
        const model = new ResourceModel(request.desiredResourceState);
        const oldModel = request.previousResourceState;
        const progress = ProgressEvent.progress<ProgressEvent<ResourceModel, CallbackContext>>(model);
        
        try {
            if (!(session instanceof SessionProxy)) {
                throw new exceptions.InternalFailure('Session not initialized');
            }
            
            logger.log(`Updating parameter ${model.name}`);
            
            // If the name changes, that's not allowed (create-only property)
            if (model.name !== oldModel?.name) {
                throw new exceptions.InvalidRequest('Cannot update parameter name');
            }
            
            const ssm = session.client<SSM>('SSM');
            
            // First get the existing parameter to preserve the certificate
            const existingPrivateKeyParam = await ssm.getParameter({
                Name: `${model.name}/PrivateKey`,
                WithDecryption: true
            }).promise();
            const existingPublicKeyParam = await ssm.getParameter({
                Name: `${model.name}/PublicKey`,
                WithDecryption: true
            }).promise();

            let privateKey = existingPrivateKeyParam.Parameter.Value;
            let publicKey = existingPublicKeyParam.Parameter.Value;
            if (model.certificateOptions) {
                if (model.certificateOptions.serial === oldModel.certificateOptions.serial) {
                    // If the certificate options haven't changed, keep the existing certificate
                    privateKey = existingPrivateKeyParam.Parameter.Value;
                    publicKey = existingPublicKeyParam.Parameter.Value;
                } else {
                    // Otherwise, generate a certificate if certificateOptions changed
                    const certificateOptions: CertificateOptions = model.certificateOptions;
                    const certificate = generateCertificates({});
                    privateKey = certificate.privateKey;
                    publicKey = certificate.publicKey;
                }
            } else {
                throw new exceptions.InvalidRequest('Must specify CertificateOptions');
            }
            
            // Update the parameter with the new values
            const params: SSM.Types.PutParameterRequest = {
                Name: `${model.name}/PrivateKey`,
                Type: 'SecureString',
                Value: privateKey,
                Overwrite: true
            };
            if (model.description) params.Description = model.description;
            if (model.keyId) params.KeyId = model.keyId;
            if (model.tier) params.Tier = model.tier;
            await ssm.putParameter(params).promise();

            const publicKeyParams: SSM.Types.PutParameterRequest = {
                Name: `${model.name}/PublicKey`,
                Type: 'String',
                Value: publicKey,
                Overwrite: true
            };
            if (model.description) publicKeyParams.Description = model.description;
            if (model.keyId) publicKeyParams.KeyId = model.keyId;
            if (model.tier) publicKeyParams.Tier = model.tier;
            await ssm.putParameter(publicKeyParams).promise();
            
            // Compare tags from desired state to existing state and update as needed with add or remove tag
            const desiredTags = new Set(request.desiredResourceState.tags);
            const existingTags = new Set(oldModel?.tags || []);
            const tagsToAdd = new Set([...desiredTags].filter(tag => !existingTags.has(tag)));
            // Extract keys from desired tags for comparison
            const desiredTagKeys = new Set(Array.from(desiredTags).map(tag => (tag as any).Key));
            const tagsToRemove = new Set([...existingTags].filter(tag => !desiredTagKeys.has((tag as any).Key)));
            if (tagsToRemove.size > 0) {
                await ssm.removeTagsFromResource({
                    ResourceType: 'Parameter',
                    ResourceId: `${model.name}/PrivateKey`,
                    TagKeys: Array.from(tagsToRemove).map(tag => (tag as any).Key)
                }).promise();
                await ssm.removeTagsFromResource({
                    ResourceType: 'Parameter',
                    ResourceId: `${model.name}/PublicKey`,
                    TagKeys: Array.from(tagsToRemove).map(tag => (tag as any).Key)
                }).promise();
            }
            if (tagsToAdd.size > 0) {
                await ssm.addTagsToResource({
                    ResourceType: 'Parameter',
                    ResourceId: `${model.name}/PrivateKey`,
                    Tags: Array.from(tagsToAdd) as any as SSM.TagList
                }).promise();
                await ssm.addTagsToResource({
                    ResourceType: 'Parameter',
                    ResourceId: `${model.name}/PublicKey`,
                    Tags: Array.from(tagsToAdd) as any as SSM.TagList
                }).promise();
            }

            // Set the generated value on the model
            model.privateKey = privateKey;
            model.publicKey = publicKey;
            progress.resourceModel = model;
            progress.status = OperationStatus.Success;
        } catch (err) {
            logger.log(err);
            throw new exceptions.InternalFailure(err.message);
        }
        return progress;
    }

    /**
     * CloudFormation invokes this handler when the resource is deleted, either when
     * the resource is deleted from the stack as part of a stack update operation,
     * or the stack itself is deleted.
     *
     * @param session Current AWS session passed through from caller
     * @param request The request object for the provisioning request passed to the implementor
     * @param callbackContext Custom context object to allow the passing through of additional
     * state or metadata between subsequent retries
     * @param typeConfiguration Configuration data for this resource type, in the given account
     * and region
     * @param logger Logger to proxy requests to default publishers
     */
    @handlerEvent(Action.Delete)
    public async delete(
        session: Optional<SessionProxy>,
        request: ResourceHandlerRequest<ResourceModel>,
        callbackContext: CallbackContext,
        logger: LoggerProxy,
        typeConfiguration: TypeConfigurationModel,
    ): Promise<ProgressEvent<ResourceModel, CallbackContext>> {
        const model = new ResourceModel(request.desiredResourceState);
        const progress = ProgressEvent.progress<ProgressEvent<ResourceModel, CallbackContext>>();
        
        try {
            if (!(session instanceof SessionProxy)) {
                throw new exceptions.InternalFailure('Session not initialized');
            }
            
            logger.log(`Deleting parameter ${model.name}`);
            const ssm = session.client<SSM>('SSM');
            
            await ssm.deleteParameter({
                Name: `${model.name}/PrivateKey`
            }).promise();
            await ssm.deleteParameter({
                Name: `${model.name}/PublicKey`
            }).promise();
            
            progress.status = OperationStatus.Success;
        } catch (err) {
            logger.log(err);
            throw new exceptions.InternalFailure(err.message);
        }
        return progress;
    }

    /**
     * CloudFormation invokes this handler as part of a stack update operation when
     * detailed information about the resource's current state is required.
     *
     * @param session Current AWS session passed through from caller
     * @param request The request object for the provisioning request passed to the implementor
     * @param callbackContext Custom context object to allow the passing through of additional
     * state or metadata between subsequent retries
     * @param typeConfiguration Configuration data for this resource type, in the given account
     * and region
     * @param logger Logger to proxy requests to default publishers
     */
    @handlerEvent(Action.Read)
    public async read(
        session: Optional<SessionProxy>,
        request: ResourceHandlerRequest<ResourceModel>,
        callbackContext: CallbackContext,
        logger: LoggerProxy,
        typeConfiguration: TypeConfigurationModel,
    ): Promise<ProgressEvent<ResourceModel, CallbackContext>> {
        const model = new ResourceModel(request.desiredResourceState);
        
        try {
            if (!(session instanceof SessionProxy)) {
                throw new exceptions.InternalFailure('Session not initialized');
            }
            
            logger.log(`Reading parameter ${model.name}`);
            const ssm = session.client<SSM>('SSM');
            
            const responsePrivateKey = await ssm.getParameter({
                Name: `${model.name}/PrivateKey`,
                WithDecryption: true
            }).promise();
            const responsePublicKey = await ssm.getParameter({
                Name: `${model.name}/PublicKey`,
                WithDecryption: true
            }).promise();
            
            model.privateKeyArn = responsePrivateKey.Parameter.ARN;
            model.privateKey = responsePrivateKey.Parameter.Value;
            model.publicKeyArn = responsePublicKey.Parameter.ARN;
            model.publicKey = responsePublicKey.Parameter.Value;

            
            const progress = ProgressEvent.success<ProgressEvent<ResourceModel, CallbackContext>>(model);
            return progress;
        } catch (err) {
            logger.log(err);
            throw new exceptions.InternalFailure(err.message);
        }
    }

    /**
     * CloudFormation invokes this handler when summary information about multiple
     * resources of this resource provider is required.
     *
     * @param session Current AWS session passed through from caller
     * @param request The request object for the provisioning request passed to the implementor
     * @param callbackContext Custom context object to allow the passing through of additional
     * state or metadata between subsequent retries
     * @param typeConfiguration Configuration data for this resource type, in the given account
     * and region
     * @param logger Logger to proxy requests to default publishers
     */
    @handlerEvent(Action.List)
    public async list(
        session: Optional<SessionProxy>,
        request: ResourceHandlerRequest<ResourceModel>,
        callbackContext: CallbackContext,
        logger: LoggerProxy,
        typeConfiguration: TypeConfigurationModel,
    ): Promise<ProgressEvent<ResourceModel, CallbackContext>> {
        try {
            if (!(session instanceof SessionProxy)) {
                throw new exceptions.InternalFailure('Session not initialized');
            }
            
            logger.log('Listing parameters');
            const ssm = session.client<SSM>('SSM');
            
            const response = await ssm.describeParameters().promise();
            const models = response.Parameters.map(param => {
                const model = new ResourceModel();
                model.name = param.Name;
                return model;
            });
            
            const progress = ProgressEvent.builder<ProgressEvent<ResourceModel, CallbackContext>>()
                .status(OperationStatus.Success)
                .resourceModels(models)
                .build();
                
            return progress;
        } catch (err) {
            logger.log(err);
            throw new exceptions.InternalFailure(err.message);
        }
    }
}

// @ts-ignore // if running against v1.0.1 or earlier of plugin the 5th argument is not known but best to ignored (runtime code may warn)
export const resource = new Resource(ResourceModel.TYPE_NAME, ResourceModel, null, null, TypeConfigurationModel)!;

// Entrypoint for production usage after registered in CloudFormation
export const entrypoint = resource.entrypoint;

// Entrypoint used for local testing
export const testEntrypoint = resource.testEntrypoint;
